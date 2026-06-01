import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { ApiError } from "../utils/ApiError.js";
import { ProductivityDailyLog } from "../models/ProductivityDailyLog.js";
import { ProductivityResourceLink } from "../models/ProductivityResourceLink.js";
import { ProductivityApproval } from "../models/ProductivityApproval.js";
import { ProductivityComment } from "../models/ProductivityComment.js";
import { ProductivityFileVersion } from "../models/ProductivityFileVersion.js";
import { ProductivityActivityLog } from "../models/ProductivityActivityLog.js";
import { ProductivityDocument } from "../models/ProductivityDocument.js";
import { ProductivityCalendarEvent } from "../models/ProductivityCalendarEvent.js";
import { ProductivityTask } from "../models/ProductivityTask.js";
import { ProductivityProject } from "../models/ProductivityProject.js";
import { ProductivityNotification } from "../models/ProductivityNotification.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CUSTOM_UPLOAD_ROOT = path.join(__dirname, "../../uploads/custom");

export function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

export function isTeamLeader(role) {
  return ["owner", "admin", "manager", "tenant-admin"].includes(role);
}

export function isReadOnlyRole(role) {
  return role === "viewer";
}

export function assertCanWrite(req) {
  const role = req.workspaceAccess?.workspaceRole ?? req.user?.workspaceRole;
  if (isReadOnlyRole(role)) {
    throw ApiError.forbidden("Viewers have read-only access");
  }
}

export function assertTeamLeader(req) {
  const role = req.workspaceAccess?.workspaceRole;
  if (!isTeamLeader(role)) {
    throw ApiError.forbidden("Team leader access required");
  }
}

export async function recordActivity({
  tenantId,
  workspaceId,
  actorId,
  type,
  title,
  body = "",
  projectId = null,
  entityType = null,
  entityId = null,
  metadata = {},
}) {
  const log = await ProductivityActivityLog.create({
    tenantId,
    workspaceId,
    actorId,
    type,
    title,
    body,
    projectId,
    entityType,
    entityId,
    metadata,
  });
  return log;
}

export async function notifyWorkspaceLeaders({
  tenantId,
  workspaceId,
  type,
  title,
  body = "",
  linkView = "overview",
  excludeUserId = null,
}) {
  const leaders = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId,
    workspaceRole: { $in: ["owner", "admin", "manager"] },
  }).lean();

  const rows = leaders
    .filter((a) => !excludeUserId || String(a.userId) !== String(excludeUserId))
    .map((a) => ({
      tenantId,
      workspaceId,
      userId: a.userId,
      type,
      title,
      body,
      linkView,
    }));

  if (rows.length) {
    await ProductivityNotification.insertMany(rows);
  }
}

export async function notifyUser({
  tenantId,
  workspaceId,
  userId,
  type,
  title,
  body = "",
  linkView = "overview",
}) {
  if (!userId) return;
  await ProductivityNotification.create({
    tenantId,
    workspaceId,
    userId,
    type,
    title,
    body,
    linkView,
  });
}

export async function requestApproval({
  tenantId,
  workspaceId,
  projectId,
  entityType,
  entityId,
  requestedBy,
  title,
}) {
  const approval = await ProductivityApproval.create({
    tenantId,
    workspaceId,
    projectId,
    entityType,
    entityId,
    requestedBy,
    status: "pending",
  });

  await notifyWorkspaceLeaders({
    tenantId,
    workspaceId,
    type: "approval_requested",
    title: `Approval requested: ${title}`,
    linkView: "approvals",
    excludeUserId: requestedBy,
  });

  return approval;
}

function mapId(doc) {
  if (!doc) return doc;
  const o = typeof doc.toJSON === "function" ? doc.toJSON() : { ...doc };
  if (o._id) {
    o.id = String(o._id);
    delete o._id;
  }
  return o;
}

export async function listDailyLogs(tenantId, workspaceId, query = {}, user) {
  const filter = { ...scope(tenantId, workspaceId) };
  if (query.userId) filter.userId = query.userId;
  if (query.projectId) filter.projectId = query.projectId;
  if (query.from || query.to) {
    filter.logDate = {};
    if (query.from) filter.logDate.$gte = new Date(query.from);
    if (query.to) filter.logDate.$lte = new Date(query.to);
  }

  if (!isTeamLeader(user.role) && query.userId && String(query.userId) !== String(user.id)) {
    throw ApiError.forbidden("Cannot view another member's logs");
  }
  if (!isTeamLeader(user.role) && !query.userId) {
    filter.userId = user.id;
  }

  const logs = await ProductivityDailyLog.find(filter).sort({ logDate: -1, createdAt: -1 }).lean();
  return logs.map((l) => ({ ...l, id: String(l._id) }));
}

export async function createDailyLog(req, body) {
  assertCanWrite(req);
  const s = scope(req.user.tenantId, req.workspace._id);
  const logDate = body.logDate ? new Date(body.logDate) : new Date();

  const log = await ProductivityDailyLog.create({
    ...s,
    userId: req.user._id,
    projectId: body.projectId || null,
    relatedTaskId: body.relatedTaskId || null,
    title: (body.title ?? "").trim(),
    description: body.description ?? "",
    logDate,
    timeSpentMinutes: Number(body.timeSpentMinutes) || 0,
    completionPercentage: Number(body.completionPercentage) || 0,
    blockers: body.blockers ?? "",
    priority: body.priority ?? "medium",
    status: body.status ?? "in_progress",
    attachments: body.attachments ?? [],
    links: body.links ?? [],
    notes: body.notes ?? "",
    approvalStatus: body.requestApproval ? "pending" : "none",
  });

  if (body.requestApproval) {
    await requestApproval({
      ...s,
      projectId: log.projectId,
      entityType: "daily_log",
      entityId: log._id,
      requestedBy: req.user._id,
      title: log.title,
    });
  }

  await recordActivity({
    ...s,
    actorId: req.user._id,
    type: "daily_log_created",
    title: `Daily log: ${log.title}`,
    projectId: log.projectId,
    entityType: "daily_log",
    entityId: log._id,
  });

  await notifyWorkspaceLeaders({
    ...s,
    type: "daily_log",
    title: `Progress logged: ${log.title}`,
    linkView: "daily-log",
    excludeUserId: req.user._id,
  });

  return mapId(log);
}

export async function updateDailyLog(req, logId, body) {
  assertCanWrite(req);
  const s = scope(req.user.tenantId, req.workspace._id);
  const log = await ProductivityDailyLog.findOne({ ...s, _id: logId });
  if (!log) throw ApiError.notFound("Daily log not found");

  const role = req.workspaceAccess?.workspaceRole;
  if (!isTeamLeader(role) && String(log.userId) !== String(req.user._id)) {
    throw ApiError.forbidden("Cannot edit another member's log");
  }

  const fields = [
    "title",
    "description",
    "projectId",
    "relatedTaskId",
    "logDate",
    "timeSpentMinutes",
    "completionPercentage",
    "blockers",
    "priority",
    "status",
    "attachments",
    "links",
    "notes",
  ];
  for (const f of fields) {
    if (body[f] !== undefined) {
      if (f === "logDate") log.logDate = new Date(body.logDate);
      else log[f] = body[f];
    }
  }
  await log.save();

  await recordActivity({
    ...s,
    actorId: req.user._id,
    type: "daily_log_updated",
    title: `Updated log: ${log.title}`,
    entityType: "daily_log",
    entityId: log._id,
  });

  return mapId(log);
}

export async function listResourceLinks(tenantId, workspaceId, query = {}) {
  const filter = { ...scope(tenantId, workspaceId) };
  if (query.projectId) filter.projectId = query.projectId;
  if (query.type) filter.type = query.type;
  const links = await ProductivityResourceLink.find(filter).sort({ createdAt: -1 }).lean();
  return links.map((l) => ({ ...l, id: String(l._id) }));
}

export async function createResourceLink(req, body) {
  assertCanWrite(req);
  const s = scope(req.user.tenantId, req.workspace._id);
  if (!body.url?.trim()) throw ApiError.badRequest("url is required");

  const link = await ProductivityResourceLink.create({
    ...s,
    title: (body.title || body.url).trim(),
    url: body.url.trim(),
    type: body.type ?? "other",
    projectId: body.projectId || null,
    visibility: body.visibility ?? "workspace",
    tags: body.tags ?? [],
    uploadedBy: req.user._id,
  });

  await recordActivity({
    ...s,
    actorId: req.user._id,
    type: "resource_added",
    title: `Resource: ${link.title}`,
    projectId: link.projectId,
    entityType: "resource",
    entityId: link._id,
  });

  await notifyWorkspaceLeaders({
    ...s,
    type: "resource_added",
    title: `New resource: ${link.title}`,
    linkView: "resources",
    excludeUserId: req.user._id,
  });

  return mapId(link);
}

/** Load requester names and linked entity summaries for approval review UI. */
export async function enrichApprovals(rows) {
  if (!rows.length) return [];

  const requesterIds = [...new Set(rows.map((r) => String(r.requestedBy)).filter(Boolean))];
  const projectIds = [
    ...new Set(rows.map((r) => r.projectId).filter(Boolean).map((id) => String(id))),
  ];

  const [users, projects] = await Promise.all([
    requesterIds.length
      ? User.find({ _id: { $in: requesterIds } }).select("name email").lean()
      : [],
    projectIds.length
      ? ProductivityProject.find({ _id: { $in: projectIds } }).select("name").lean()
      : [],
  ]);

  const userById = Object.fromEntries(
    users.map((u) => [String(u._id), u.name?.trim() || u.email || "Member"]),
  );
  const projectById = Object.fromEntries(projects.map((p) => [String(p._id), p.name]));

  const idsByType = {
    daily_log: [],
    task: [],
    document: [],
    calendar_entry: [],
  };
  for (const r of rows) {
    if (idsByType[r.entityType]) idsByType[r.entityType].push(String(r.entityId));
  }

  const entityByKey = {};

  if (idsByType.daily_log.length) {
    const logs = await ProductivityDailyLog.find({ _id: { $in: idsByType.daily_log } })
      .select(
        "title description logDate timeSpentMinutes completionPercentage blockers notes links status",
      )
      .lean();
    for (const l of logs) {
      entityByKey[`daily_log:${String(l._id)}`] = {
        entityTitle: l.title,
        entityDescription: l.description ?? "",
        logDate: l.logDate,
        timeSpentMinutes: l.timeSpentMinutes ?? 0,
        completionPercentage: l.completionPercentage ?? 0,
        blockers: l.blockers ?? "",
        notes: l.notes ?? "",
        links: l.links ?? [],
        entityStatus: l.status,
      };
    }
  }

  if (idsByType.task.length) {
    const tasks = await ProductivityTask.find({ _id: { $in: idsByType.task } })
      .select("title description status priority dueDate")
      .lean();
    for (const t of tasks) {
      entityByKey[`task:${String(t._id)}`] = {
        entityTitle: t.title,
        entityDescription: t.description ?? "",
        entityStatus: t.status,
        taskPriority: t.priority,
        dueDate: t.dueDate,
      };
    }
  }

  if (idsByType.document.length) {
    const docs = await ProductivityDocument.find({ _id: { $in: idsByType.document } })
      .select("name kind mimeType currentVersion")
      .lean();
    for (const d of docs) {
      const versionLabel = d.currentVersion ? ` · v${d.currentVersion}` : "";
      entityByKey[`document:${String(d._id)}`] = {
        entityTitle: d.name,
        entityDescription: `${d.kind || "File"}${versionLabel}`,
      };
    }
  }

  if (idsByType.calendar_entry.length) {
    const events = await ProductivityCalendarEvent.find({ _id: { $in: idsByType.calendar_entry } })
      .select("title description startAt eventType")
      .lean();
    for (const e of events) {
      entityByKey[`calendar_entry:${String(e._id)}`] = {
        entityTitle: e.title,
        entityDescription: e.description ?? "",
        eventType: e.eventType,
        eventStartAt: e.startAt,
      };
    }
  }

  return rows.map((r) => {
    const id = String(r._id);
    const entity = entityByKey[`${r.entityType}:${String(r.entityId)}`] ?? {};
    const requestedByKey = String(r.requestedBy);

    return {
      ...r,
      id,
      requestedBy: requestedByKey,
      requestedByName: userById[requestedByKey] ?? "Member",
      projectId: r.projectId ? String(r.projectId) : undefined,
      projectName: r.projectId ? projectById[String(r.projectId)] : undefined,
      entityTitle: entity.entityTitle,
      entityDescription: entity.entityDescription,
      logDate: entity.logDate,
      timeSpentMinutes: entity.timeSpentMinutes,
      completionPercentage: entity.completionPercentage,
      blockers: entity.blockers,
      notes: entity.notes,
      links: entity.links,
      entityStatus: entity.entityStatus,
      taskPriority: entity.taskPriority,
      dueDate: entity.dueDate,
      eventType: entity.eventType,
      eventStartAt: entity.eventStartAt,
    };
  });
}

export async function listApprovals(tenantId, workspaceId, status) {
  const filter = { ...scope(tenantId, workspaceId) };
  if (status) filter.status = status;
  const rows = await ProductivityApproval.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  return enrichApprovals(rows);
}

export async function reviewApproval(req, approvalId, { status, reviewComment }) {
  assertTeamLeader(req);
  const s = scope(req.user.tenantId, req.workspace._id);
  const approval = await ProductivityApproval.findOne({ ...s, _id: approvalId });
  if (!approval) throw ApiError.notFound("Approval not found");

  approval.status = status;
  approval.reviewedBy = req.user._id;
  approval.reviewComment = reviewComment ?? "";
  approval.reviewedAt = new Date();
  await approval.save();

  if (approval.entityType === "daily_log") {
    await ProductivityDailyLog.updateOne(
      { _id: approval.entityId },
      { approvalStatus: status === "revision_requested" ? "revision_requested" : status },
    );
  }
  if (approval.entityType === "document") {
    await ProductivityDocument.updateOne(
      { _id: approval.entityId },
      { approvalStatus: status === "revision_requested" ? "revision_requested" : status },
    );
  }

  await notifyUser({
    ...s,
    userId: approval.requestedBy,
    type: "approval_reviewed",
    title: `Approval ${status}: ${approval.entityType}`,
    linkView: "approvals",
  });

  await recordActivity({
    ...s,
    actorId: req.user._id,
    type: "approval_reviewed",
    title: `Approval ${status}`,
    entityType: "approval",
    entityId: approval._id,
  });

  return mapId(approval);
}

export async function listComments(tenantId, workspaceId, entityType, entityId) {
  const rows = await ProductivityComment.find({
    ...scope(tenantId, workspaceId),
    entityType,
    entityId,
  })
    .sort({ createdAt: 1 })
    .lean();
  return rows.map((c) => ({ ...c, id: String(c._id) }));
}

export async function addEntityComment(req, { entityType, entityId, body }) {
  assertCanWrite(req);
  if (!body?.trim()) throw ApiError.badRequest("body is required");
  const s = scope(req.user.tenantId, req.workspace._id);

  const comment = await ProductivityComment.create({
    ...s,
    entityType,
    entityId,
    body: body.trim(),
    authorId: req.user._id,
  });

  await recordActivity({
    ...s,
    actorId: req.user._id,
    type: "comment_added",
    title: `Comment on ${entityType}`,
    entityType,
    entityId,
  });

  let notifyUserId = null;
  if (entityType === "task") {
    const task = await ProductivityTask.findById(entityId).lean();
    if (task?.createdBy && String(task.createdBy) !== String(req.user._id)) {
      notifyUserId = task.createdBy;
    }
    for (const uid of task?.assigneeIds ?? []) {
      if (String(uid) !== String(req.user._id)) {
        await notifyUser({
          ...s,
          userId: uid,
          type: "comment_added",
          title: `Comment on task: ${task.title}`,
          linkView: "tasks",
        });
      }
    }
  }

  if (notifyUserId) {
    await notifyUser({
      ...s,
      userId: notifyUserId,
      type: "comment_added",
      title: "New comment on your work",
      linkView: entityType === "task" ? "tasks" : "overview",
    });
  }

  return mapId(comment);
}

/** Attach display names for activity actors (team leaders need to see who did what). */
export async function enrichActivitiesWithActors(rows) {
  const actorIds = [
    ...new Set(rows.map((a) => a.actorId).filter(Boolean).map((id) => String(id))),
  ];
  const byId = {};
  if (actorIds.length) {
    const users = await User.find({ _id: { $in: actorIds } }).select("name email").lean();
    for (const u of users) {
      byId[String(u._id)] = u.name?.trim() || u.email || "Member";
    }
  }
  return rows.map((a) => {
    const id = String(a._id);
    const actorKey = a.actorId ? String(a.actorId) : null;
    return {
      ...a,
      id,
      actorId: actorKey ?? undefined,
      actorName: actorKey ? (byId[actorKey] ?? "Member") : undefined,
    };
  });
}

export async function listActivityLogs(tenantId, workspaceId, limit = 50) {
  const rows = await ProductivityActivityLog.find(scope(tenantId, workspaceId))
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
  return enrichActivitiesWithActors(rows);
}

export async function getAnalytics(tenantId, workspaceId) {
  const s = scope(tenantId, workspaceId);
  const now = new Date();
  const weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);
  const monthAgo = new Date(now);
  monthAgo.setDate(monthAgo.getDate() - 30);

  const [tasks, logs, members, approvalsPending] = await Promise.all([
    ProductivityTask.find(s).lean(),
    ProductivityDailyLog.find({ ...s, logDate: { $gte: monthAgo } }).lean(),
    UserWorkspaceAccess.find({ tenantId, workspaceId }).lean(),
    ProductivityApproval.countDocuments({ ...s, status: "pending" }),
  ]);

  const done = tasks.filter((t) => t.status === "done").length;
  const overdue = tasks.filter(
    (t) => t.dueDate && t.status !== "done" && new Date(t.dueDate) < now,
  ).length;
  const delayed = overdue;

  const activeUserIds = new Set(
    logs.filter((l) => new Date(l.logDate) >= weekAgo).map((l) => String(l.userId)),
  );
  const memberIds = members.map((m) => String(m.userId));
  const inactiveMembers = memberIds.filter((id) => !activeUserIds.has(id));

  const logsByDay = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    logsByDay[key] = 0;
  }
  for (const log of logs) {
    const key = new Date(log.logDate).toISOString().slice(0, 10);
    if (logsByDay[key] !== undefined) logsByDay[key] += 1;
  }
  const chartData = Object.entries(logsByDay).map(([iso, count]) => {
    const d = new Date(iso);
    return { label: d.toLocaleDateString("en-US", { weekday: "short" }), value: count };
  });

  const workload = {};
  for (const t of tasks) {
    if (t.status === "done") continue;
    for (const uid of t.assigneeIds ?? []) {
      const k = String(uid);
      workload[k] = (workload[k] || 0) + 1;
    }
  }

  return {
    tasksTotal: tasks.length,
    tasksCompleted: done,
    tasksOverdue: overdue,
    tasksDelayed: delayed,
    completionRate: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    activeMembers: activeUserIds.size,
    inactiveMembers: inactiveMembers.length,
    inactiveMemberIds: inactiveMembers,
    pendingApprovals: approvalsPending,
    dailyLogsThisMonth: logs.length,
    chartData,
    workloadByUser: workload,
  };
}

export async function getProjectDetail(tenantId, workspaceId, projectId) {
  const project = await ProductivityProject.findOne({
    ...scope(tenantId, workspaceId),
    _id: projectId,
    archived: false,
  }).lean();
  if (!project) return null;

  const [tasks, documents, events, resources, approvals, comments] = await Promise.all([
    ProductivityTask.find({ projectId }).sort({ order: 1 }).lean(),
    ProductivityDocument.find({ projectId }).sort({ createdAt: -1 }).lean(),
    ProductivityCalendarEvent.find({ projectId }).sort({ startAt: 1 }).limit(30).lean(),
    ProductivityResourceLink.find({ projectId }).sort({ createdAt: -1 }).lean(),
    ProductivityApproval.find({ projectId, status: "pending" }).lean(),
    ProductivityComment.find({ entityType: "project", entityId: projectId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
  ]);

  const done = tasks.filter((t) => t.status === "done").length;
  const progress = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  const activities = await ProductivityActivityLog.find({
    ...scope(tenantId, workspaceId),
    projectId,
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  return {
    project: { ...project, id: String(project._id), progress },
    tasks: tasks.map((t) => ({ ...t, id: String(t._id) })),
    documents: documents.map((d) => ({ ...d, id: String(d._id) })),
    events: events.map((e) => ({ ...e, id: String(e._id) })),
    resources: resources.map((r) => ({ ...r, id: String(r._id) })),
    pendingApprovals: await enrichApprovals(approvals),
    comments: comments.map((c) => ({ ...c, id: String(c._id) })),
    activities: activities.map((a) => ({ ...a, id: String(a._id) })),
  };
}

export function ensureCustomUploadDir(workspaceId) {
  const dir = path.join(CUSTOM_UPLOAD_ROOT, String(workspaceId));
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function addDocumentVersion(req, documentId, file) {
  assertCanWrite(req);
  const s = scope(req.user.tenantId, req.workspace._id);
  const doc = await ProductivityDocument.findOne({ ...s, _id: documentId });
  if (!doc) throw ApiError.notFound("Document not found");

  const destDir = ensureCustomUploadDir(req.workspace._id);
  const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storedName = `${Date.now()}-${safeName}`;
  const destPath = path.join(destDir, storedName);
  if (file.path) fs.renameSync(file.path, destPath);
  else throw ApiError.badRequest("Invalid upload");

  const url = `/uploads/custom/${req.workspace._id}/${storedName}`;
  const nextVersion = (doc.currentVersion || 1) + 1;

  const version = await ProductivityFileVersion.create({
    ...s,
    documentId: doc._id,
    version: nextVersion,
    name: doc.name,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    url,
    uploadedBy: req.user._id,
    approvalStatus: "pending",
  });

  doc.url = url;
  doc.mimeType = file.mimetype;
  doc.sizeBytes = file.size;
  doc.currentVersion = nextVersion;
  doc.approvalStatus = "pending";
  await doc.save();

  await requestApproval({
    ...s,
    projectId: doc.projectId,
    entityType: "document",
    entityId: doc._id,
    requestedBy: req.user._id,
    title: doc.name,
  });

  await recordActivity({
    ...s,
    actorId: req.user._id,
    type: "file_version_uploaded",
    title: `New version: ${doc.name}`,
    projectId: doc.projectId,
    entityType: "document",
    entityId: doc._id,
  });

  return { document: mapId(doc), version: mapId(version) };
}

export async function listDocumentVersions(tenantId, workspaceId, documentId) {
  const rows = await ProductivityFileVersion.find({
    ...scope(tenantId, workspaceId),
    documentId,
  })
    .sort({ version: -1 })
    .lean();
  return rows.map((v) => ({ ...v, id: String(v._id) }));
}
