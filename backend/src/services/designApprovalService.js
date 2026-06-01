import mongoose from "mongoose";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { DesignProject } from "../models/DesignProject.js";
import { DesignTask } from "../models/DesignTask.js";
import { DesignList } from "../models/DesignList.js";
import { DesignRevision } from "../models/DesignRevision.js";
import { DesignDeliverable } from "../models/DesignDeliverable.js";
import { DesignCreativeUpload } from "../models/DesignCreativeUpload.js";
import { DesignContentPost } from "../models/DesignContentPost.js";
import { DesignDesignerApproval } from "../models/DesignDesignerApproval.js";
import { DesignMarketingApproval } from "../models/DesignMarketingApproval.js";
import { DesignSubmission } from "../models/DesignSubmission.js";
import { DesignApproval } from "../models/DesignApproval.js";
import { DesignApprovalComment } from "../models/DesignApprovalComment.js";
import { DesignApprovalActivity } from "../models/DesignApprovalActivity.js";
import { DesignDeliverableVersion } from "../models/DesignDeliverableVersion.js";
import { DesignProjectActivity } from "../models/DesignProjectActivity.js";
import { DesignNotification } from "../models/DesignNotification.js";
import { resolveDesignPersona } from "./designAgencyService.js";
import { createDesignNotification, recordDesignActivity, notifyUsers } from "./designSyncService.js";

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

function mapId(doc) {
  if (!doc) return null;
  const raw = doc.toJSON ? doc.toJSON() : doc;
  const id = raw.id ?? raw._id;
  return { ...raw, id: id != null ? String(id) : undefined };
}

const PENDING_STATUSES = ["submitted", "under_review", "revised", "client_review"];
const REVISION_STATUSES = ["changes_requested"];
const APPROVED_STATUSES = ["approved", "published"];
const REJECTED_STATUSES = ["rejected"];

async function loadMembers(tenantId, workspaceId) {
  const accesses = await UserWorkspaceAccess.find({ tenantId, workspaceId }).lean();
  const userIds = accesses.map((a) => a.userId);
  const users = userIds.length
    ? await User.find({ _id: { $in: userIds } }).select("name email").lean()
    : [];
  const byId = Object.fromEntries(users.map((u) => [String(u._id), u]));
  return accesses.map((a) => ({
    userId: String(a.userId),
    name: byId[String(a.userId)]?.name ?? "Member",
    email: byId[String(a.userId)]?.email ?? "",
    workspaceRole: a.workspaceRole,
    persona: resolveDesignPersona(a.workspaceRole),
  }));
}

async function notifyUser({ tenantId, workspaceId, userId, type, title, body, linkId }) {
  return createDesignNotification({
    tenantId,
    workspaceId,
    userId,
    type,
    title,
    body,
    linkKind: "approval",
    linkId,
  });
}

async function recordProjectActivity(tenantId, workspaceId, actorId, payload) {
  return recordDesignActivity({
    tenantId,
    workspaceId,
    actorId,
    type: "approval_requested",
    ...payload,
  });
}

async function recordApprovalActivity(tenantId, workspaceId, approvalId, actorId, payload) {
  return DesignApprovalActivity.create({
    ...scope(tenantId, workspaceId),
    approvalId,
    actorId,
    ...payload,
  });
}

function pushHistory(approval, action, by, note, fromStatus, toStatus) {
  approval.approvalHistory.push({
    action,
    by,
    at: new Date(),
    note: note ?? "",
    fromStatus: fromStatus ?? approval.status,
    toStatus: toStatus ?? approval.status,
  });
}

async function enrichApprovals(approvals, members, projects) {
  const memberById = Object.fromEntries(members.map((m) => [m.userId, m]));
  const projectById = Object.fromEntries(projects.map((p) => [String(p._id ?? p.id), p]));
  return approvals.map((a) => {
    const raw = mapId(a);
    const uid = String(a.createdBy);
    const rid = a.reviewerId ? String(a.reviewerId) : null;
    const pid = a.projectId ? String(a.projectId) : null;
    return {
      ...raw,
      creatorName: memberById[uid]?.name ?? "Member",
      creatorPersona: a.creatorRole || memberById[uid]?.persona,
      reviewerName: rid ? memberById[rid]?.name : undefined,
      projectName: pid ? projectById[pid]?.name : undefined,
    };
  });
}

/** Import legacy pending items into DesignApproval if missing */
async function syncLegacyApprovals(tenantId, workspaceId) {
  const s = scope(tenantId, workspaceId);
  const existing = await DesignApproval.find(s).select("subjectType subjectId legacySource").lean();
  const keys = new Set(existing.map((e) => `${e.subjectType}:${e.subjectId}`));

  const imports = [];

  const revisions = await DesignRevision.find({
    ...s,
    status: { $in: ["pending", "in_review", "needs_revision", "minor_changes"] },
  }).lean();
  for (const r of revisions) {
    const key = `revision:${r._id}`;
    if (keys.has(key)) continue;
    imports.push({
      ...s,
      projectId: r.projectId,
      taskId: r.taskId,
      subjectType: "revision",
      subjectId: String(r._id),
      title: r.title,
      description: r.feedback ?? "",
      status: r.status === "needs_revision" ? "changes_requested" : "under_review",
      revisionNumber: 1,
      createdBy: r.assigneeId ?? r.requestedBy,
      creatorRole: "graphic_designer",
      dueDate: r.dueDate,
      legacySource: "DesignRevision",
    });
  }

  const deliverables = await DesignDeliverable.find({
    ...s,
    approvalStatus: { $in: ["pending", "changes_requested"] },
  }).lean();
  for (const d of deliverables) {
    const key = `deliverable:${d._id}`;
    if (keys.has(key)) continue;
    imports.push({
      ...s,
      projectId: d.projectId,
      subjectType: "deliverable",
      subjectId: String(d._id),
      title: d.title,
      description: d.description ?? "",
      status: d.approvalStatus === "changes_requested" ? "changes_requested" : "under_review",
      revisionNumber: d.version ?? 1,
      createdBy: d.uploadedBy,
      files: d.fileUrl ? [{ name: d.title, url: d.fileUrl, mimeType: d.kind }] : [],
      legacySource: "DesignDeliverable",
    });
  }

  const designerApprovals = await DesignDesignerApproval.find({
    ...s,
    status: { $in: ["pending", "revision_needed"] },
  }).lean();
  for (const da of designerApprovals) {
    const key = `designer_approval:${da._id}`;
    if (keys.has(key)) continue;
    imports.push({
      ...s,
      projectId: da.projectId,
      taskId: da.taskId,
      subjectType: "designer_approval",
      subjectId: String(da._id),
      title: da.title,
      description: da.notes ?? "",
      status: da.status === "revision_needed" ? "changes_requested" : "under_review",
      createdBy: da.submittedBy,
      creatorRole: "graphic_designer",
      legacySource: "DesignDesignerApproval",
    });
  }

  const uploads = await DesignCreativeUpload.find({
    ...s,
    status: { $in: ["submitted", "in_review"] },
  }).lean();
  for (const u of uploads) {
    const key = `upload:${u._id}`;
    if (keys.has(key)) continue;
    const ver = u.versions?.[u.versions.length - 1];
    imports.push({
      ...s,
      projectId: u.projectId,
      taskId: u.taskId,
      subjectType: "upload",
      subjectId: String(u._id),
      title: u.title,
      status: "under_review",
      revisionNumber: u.currentVersion ?? 1,
      createdBy: u.uploadedBy,
      files: [{ name: u.fileName, url: u.fileUrl, mimeType: u.mimeType, version: u.currentVersion }],
      legacySource: "DesignCreativeUpload",
    });
  }

  const posts = await DesignContentPost.find({
    ...s,
    approvalStatus: "pending",
  }).lean();
  for (const p of posts) {
    const key = `post:${p._id}`;
    if (keys.has(key)) continue;
    imports.push({
      ...s,
      projectId: p.projectId,
      subjectType: "post",
      subjectId: String(p._id),
      title: p.title,
      description: p.caption ?? "",
      status: "under_review",
      createdBy: p.createdBy,
      creatorRole: "social_media",
      legacySource: "DesignContentPost",
    });
  }

  const marketing = await DesignMarketingApproval.find({ ...s, status: "pending" }).lean();
  for (const m of marketing) {
    const key = `marketing:${m._id}`;
    if (keys.has(key)) continue;
    imports.push({
      ...s,
      subjectType: "marketing",
      subjectId: String(m._id),
      title: m.title,
      description: m.description ?? "",
      status: "under_review",
      createdBy: m.requestedBy,
      creatorRole: "marketing",
      legacySource: "DesignMarketingApproval",
    });
  }

  if (imports.length) {
    await DesignApproval.insertMany(imports);
  }
  return imports.length;
}

export async function listApprovals(tenantId, workspaceId, userId, workspaceRole, query) {
  await syncLegacyApprovals(tenantId, workspaceId);
  const persona = resolveDesignPersona(workspaceRole);
  const s = scope(tenantId, workspaceId);
  const filter = { ...s };

  if (query.status) filter.status = query.status;
  if (query.projectId) filter.projectId = query.projectId;
  if (query.subjectType) filter.subjectType = query.subjectType;

  if (persona === "client") {
    const { getClientProjectIds } = await import("./designClientService.js");
    const projectIds = await getClientProjectIds(tenantId, workspaceId, userId);
    filter.clientVisible = true;
    filter.status = { $in: ["client_review", "approved", "published", "changes_requested"] };
    filter.projectId = projectIds.length ? { $in: projectIds } : { $in: [] };
  } else if (persona !== "administrator" && persona !== "project_manager") {
    filter.createdBy = userId;
  }

  const section = query.section;
  if (section === "pending") filter.status = { $in: PENDING_STATUSES };
  if (section === "revisions") filter.status = { $in: REVISION_STATUSES };
  if (section === "approved") filter.status = { $in: APPROVED_STATUSES };
  if (section === "rejected") filter.status = { $in: REJECTED_STATUSES };

  const [approvals, members, projects, comments] = await Promise.all([
    DesignApproval.find(filter).sort({ updatedAt: -1 }).limit(200).lean(),
    loadMembers(tenantId, workspaceId),
    DesignProject.find({ ...s, archived: false }).select("name color").lean(),
    DesignApprovalComment.find(s).sort({ createdAt: -1 }).limit(100).lean(),
  ]);

  const enriched = await enrichApprovals(approvals, members, projects);

  const counts = {
    pending: await DesignApproval.countDocuments({ ...s, status: { $in: PENDING_STATUSES } }),
    revisions: await DesignApproval.countDocuments({ ...s, status: { $in: REVISION_STATUSES } }),
    approved: await DesignApproval.countDocuments({ ...s, status: { $in: APPROVED_STATUSES } }),
    rejected: await DesignApproval.countDocuments({ ...s, status: { $in: REJECTED_STATUSES } }),
    clientReview: await DesignApproval.countDocuments({ ...s, status: "client_review" }),
    total: await DesignApproval.countDocuments(s),
  };

  return {
    approvals: enriched,
    counts,
    members,
    projects: projects.map((p) => mapId(p)),
    comments: comments.map((c) => mapId(c)),
    persona,
  };
}

export async function getApprovalDetail(tenantId, workspaceId, approvalId) {
  const approval = await DesignApproval.findOne({ ...scope(tenantId, workspaceId), _id: approvalId });
  if (!approval) return null;

  const [members, projects, comments, activities, versions] = await Promise.all([
    loadMembers(tenantId, workspaceId),
    DesignProject.find(scope(tenantId, workspaceId)).select("name color").lean(),
    DesignApprovalComment.find({ approvalId: approval._id }).sort({ createdAt: 1 }).lean(),
    DesignApprovalActivity.find({ approvalId: approval._id }).sort({ createdAt: 1 }).lean(),
    approval.subjectType === "deliverable"
      ? DesignDeliverableVersion.find({ deliverableId: approval.subjectId }).sort({ version: 1 }).lean()
      : [],
  ]);

  let subject = null;
  if (approval.subjectType === "upload") {
    subject = await DesignCreativeUpload.findById(approval.subjectId).lean();
  } else if (approval.subjectType === "revision") {
    subject = await DesignRevision.findById(approval.subjectId).lean();
  } else if (approval.subjectType === "deliverable") {
    subject = await DesignDeliverable.findById(approval.subjectId).lean();
  } else if (approval.subjectType === "post") {
    subject = await DesignContentPost.findById(approval.subjectId).lean();
  }

  const [enriched] = await enrichApprovals([approval], members, projects);
  const commentAuthors = Object.fromEntries(members.map((m) => [m.userId, m.name]));

  return {
    approval: enriched,
    subject: subject ? mapId(subject) : null,
    comments: comments.map((c) => ({
      ...mapId(c),
      authorName: commentAuthors[String(c.authorId)] ?? "User",
    })),
    activities: activities.map((a) => mapId(a)),
    versions: versions.map((v) => mapId(v)),
    task: approval.taskId
      ? mapId(await DesignTask.findById(approval.taskId).lean())
      : null,
  };
}

async function syncLinkedEntity(approval, action, reviewerId, body) {
  const id = approval.subjectId;
  if (!id) return;

  if (approval.subjectType === "revision") {
    const statusMap = {
      approved: "approved",
      rejected: "rejected",
      changes_requested: "needs_revision",
      published: "final_approved",
    };
    await DesignRevision.updateOne(
      { _id: id },
      { $set: { status: statusMap[action] ?? "in_review", feedback: body.note ?? "" } }
    );
  }
  if (approval.subjectType === "deliverable") {
    const statusMap = {
      approved: "approved",
      rejected: "rejected",
      changes_requested: "changes_requested",
    };
    await DesignDeliverable.updateOne(
      { _id: id },
      {
        $set: {
          approvalStatus: statusMap[action] ?? "pending",
          reviewedBy: reviewerId,
        },
      }
    );
  }
  if (approval.subjectType === "upload") {
    const statusMap = {
      approved: "approved",
      rejected: "rejected",
      changes_requested: "in_review",
    };
    await DesignCreativeUpload.updateOne({ _id: id }, { $set: { status: statusMap[action] ?? "in_review" } });
  }
  if (approval.subjectType === "post") {
    const patch = { approvalStatus: action === "approved" ? "approved" : "changes_requested" };
    if (action === "approved") patch.workflowStatus = "approved";
    if (action === "rejected") patch.workflowStatus = "cancelled";
    await DesignContentPost.updateOne({ _id: id }, { $set: patch });
  }
  if (approval.subjectType === "designer_approval") {
    const statusMap = {
      approved: "approved",
      rejected: "rejected",
      changes_requested: "revision_needed",
    };
    await DesignDesignerApproval.updateOne(
      { _id: id },
      {
        $set: {
          status: statusMap[action] ?? "pending",
          reviewedBy: reviewerId,
          reviewedAt: new Date(),
          notes: body.note ?? "",
        },
      }
    );
  }
  if (approval.subjectType === "marketing") {
    await DesignMarketingApproval.updateOne(
      { _id: id },
      {
        $set: {
          status: action === "approved" ? "approved" : action === "rejected" ? "rejected" : "changes_requested",
          reviewedBy: reviewerId,
          reviewNote: body.note ?? "",
        },
      }
    );
  }
}

async function maybeMoveKanbanTask(approval, newStatus) {
  if (!approval.taskId) return;
  const task = await DesignTask.findById(approval.taskId);
  if (!task) return;

  if (newStatus === "approved" || newStatus === "published") {
    const doneList = await DesignList.findOne({ projectId: task.projectId, statusGroup: "done" });
    task.status = "done";
    task.workflowStatus = "approved";
    task.progressPercent = 100;
    if (doneList) {
      task.listId = doneList._id;
      const maxOrder = await DesignTask.findOne({ listId: doneList._id }).sort({ order: -1 }).select("order").lean();
      task.order = (maxOrder?.order ?? 0) + 1;
    }
  } else if (newStatus === "changes_requested" || newStatus === "rejected") {
    task.status = "in_progress";
    task.workflowStatus = "revision_required";
  } else if (newStatus === "under_review") {
    task.status = "review";
    task.workflowStatus = "waiting_feedback";
  }
  await task.save();
}

export async function applyApprovalAction(tenantId, workspaceId, reviewerId, approvalId, action, body) {
  const approval = await DesignApproval.findOne({ ...scope(tenantId, workspaceId), _id: approvalId });
  if (!approval) return null;

  const fromStatus = approval.status;
  let toStatus = fromStatus;

  if (action === "approve") {
    toStatus = body.sendToClient ? "client_review" : body.publish ? "published" : "approved";
    approval.rejectionReason = "";
    approval.revisionInstructions = "";
    if (body.sendToClient) {
      approval.clientVisible = true;
      approval.clientStatus = "pending";
      approval.sentToClientAt = new Date();
    }
    if (body.publish) approval.publishedAt = new Date();
  } else if (action === "reject") {
    if (!body.reason?.trim()) throw new Error("Rejection reason is required");
    toStatus = "rejected";
    approval.rejectionReason = body.reason.trim();
  } else if (action === "revision") {
    if (!body.instructions?.trim()) throw new Error("Revision instructions are required");
    toStatus = "changes_requested";
    approval.revisionInstructions = body.instructions.trim();
    approval.revisionDueDate = body.dueDate ? new Date(body.dueDate) : undefined;
    approval.revisionNumber = (approval.revisionNumber ?? 1) + 1;
  } else if (action === "client_feedback") {
    toStatus = body.clientStatus === "approved" ? "approved" : "changes_requested";
    approval.clientStatus = body.clientStatus ?? "changes_requested";
    approval.clientFeedback = body.feedback ?? "";
  }

  pushHistory(approval, action, reviewerId, body.note ?? body.reason ?? body.instructions, fromStatus, toStatus);
  approval.status = toStatus;
  approval.reviewerId = reviewerId;
  approval.reviewedAt = new Date();
  await approval.save();

  await syncLinkedEntity(approval, toStatus === "changes_requested" ? "changes_requested" : action === "approve" ? "approved" : action === "reject" ? "rejected" : toStatus, reviewerId, body);
  await maybeMoveKanbanTask(approval, toStatus);

  await recordApprovalActivity(tenantId, workspaceId, approval._id, reviewerId, {
    projectId: approval.projectId,
    type: action === "approve" ? "approved" : action === "reject" ? "rejected" : "revision_requested",
    title: `${action}: ${approval.title}`,
    body: body.note ?? body.reason ?? body.instructions ?? "",
    metadata: { fromStatus, toStatus },
  });

  await recordProjectActivity(tenantId, workspaceId, reviewerId, {
    projectId: approval.projectId,
    taskId: approval.taskId,
    title: `Approval ${action}: ${approval.title}`,
    body: toStatus,
    metadata: { approvalId: String(approval._id) },
  });

  const notifyType =
    action === "approve" ? "approval" : action === "reject" ? "revision_request" : "revision_request";
  await notifyUser({
    tenantId,
    workspaceId,
    userId: approval.createdBy,
    type: notifyType,
    title: `Your work was ${toStatus.replace(/_/g, " ")}`,
    body: approval.title,
    linkId: String(approval._id),
  });

  return mapId(approval);
}

export async function createSubmission(tenantId, workspaceId, userId, workspaceRole, body) {
  const persona = resolveDesignPersona(workspaceRole);
  const submission = await DesignSubmission.create({
    ...scope(tenantId, workspaceId),
    projectId: body.projectId,
    taskId: body.taskId,
    createdBy: userId,
    creatorRole: persona,
    submissionType: body.submissionType ?? "design",
    title: body.title.trim(),
    description: body.description ?? "",
    notes: body.notes ?? "",
    files: body.files ?? [],
    revisionNumber: body.revisionNumber ?? 1,
    linkedIds: body.linkedIds ?? {},
    status: "submitted",
  });

  const approval = await DesignApproval.create({
    ...scope(tenantId, workspaceId),
    projectId: body.projectId,
    taskId: body.taskId,
    submissionId: submission._id,
    subjectType: body.subjectType ?? "upload",
    subjectId: body.subjectId ?? String(submission._id),
    title: submission.title,
    description: submission.description,
    status: "under_review",
    revisionNumber: submission.revisionNumber,
    createdBy: userId,
    creatorRole: persona,
    files: submission.files,
    dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
    approvalHistory: [
      { action: "submitted", by: userId, at: new Date(), note: body.notes ?? "", fromStatus: "", toStatus: "under_review" },
    ],
  });

  submission.approvalId = approval._id;
  await submission.save();

  if (body.linkedIds?.uploadId) {
    await DesignCreativeUpload.updateOne(
      { _id: body.linkedIds.uploadId },
      { $set: { status: "submitted" } }
    );
  }
  if (body.taskId) {
    await DesignTask.updateOne(
      { _id: body.taskId },
      { $set: { status: "review", workflowStatus: "waiting_feedback" } }
    );
  }

  const members = await loadMembers(tenantId, workspaceId);
  const pms = members.filter((m) => ["project_manager", "administrator"].includes(m.persona));
  for (const pm of pms) {
    await notifyUser({
      tenantId,
      workspaceId,
      userId: pm.userId,
      type: "approval",
      title: "New submission for review",
      body: submission.title,
      linkId: String(approval._id),
    });
  }

  await recordApprovalActivity(tenantId, workspaceId, approval._id, userId, {
    projectId: approval.projectId,
    type: "submitted",
    title: "Submitted for approval",
    body: submission.description?.slice(0, 120) ?? "",
  });

  return { submission: mapId(submission), approval: mapId(approval) };
}

export async function postApprovalComment(tenantId, workspaceId, userId, approvalId, body) {
  const approval = await DesignApproval.findOne({ ...scope(tenantId, workspaceId), _id: approvalId });
  if (!approval) return null;

  const comment = await DesignApprovalComment.create({
    ...scope(tenantId, workspaceId),
    approvalId,
    parentId: body.parentId,
    authorId: userId,
    body: body.body.trim(),
    visibility: body.visibility ?? "team",
    taggedUserIds: body.taggedUserIds ?? [],
  });

  await recordApprovalActivity(tenantId, workspaceId, approvalId, userId, {
    projectId: approval.projectId,
    type: "comment",
    title: "Comment added",
    body: body.body.slice(0, 80),
  });

  for (const uid of body.taggedUserIds ?? []) {
    if (String(uid) === String(userId)) continue;
    await notifyUser({
      tenantId,
      workspaceId,
      userId: uid,
      type: "approval",
      title: "Mentioned on approval",
      body: approval.title,
      linkId: String(approval._id),
    });
  }
  if (String(approval.createdBy) !== String(userId)) {
    await notifyUser({
      tenantId,
      workspaceId,
      userId: approval.createdBy,
      type: "approval",
      title: "New comment on your submission",
      body: body.body.slice(0, 80),
      linkId: String(approval._id),
    });
  }

  return mapId(comment);
}

export async function listRevisions(tenantId, workspaceId) {
  const s = scope(tenantId, workspaceId);
  const [revisions, approvals] = await Promise.all([
    DesignRevision.find(s).sort({ updatedAt: -1 }).lean(),
    DesignApproval.find({ ...s, status: { $in: [...REVISION_STATUSES, ...PENDING_STATUSES] } }).lean(),
  ]);
  return { revisions: revisions.map(mapId), approvals: approvals.map(mapId) };
}

export async function listPendingDeliverables(tenantId, workspaceId) {
  const s = scope(tenantId, workspaceId);
  await syncLegacyApprovals(tenantId, workspaceId);
  const items = await DesignDeliverable.find({
    ...s,
    approvalStatus: { $in: ["pending", "changes_requested"] },
  })
    .sort({ updatedAt: -1 })
    .lean();
  return { deliverables: items.map(mapId) };
}

export async function getApprovalAnalytics(tenantId, workspaceId, workspaceRole) {
  const persona = resolveDesignPersona(workspaceRole);
  if (persona !== "administrator" && persona !== "project_manager") {
    return { stats: {}, charts: {} };
  }

  await syncLegacyApprovals(tenantId, workspaceId);
  const s = scope(tenantId, workspaceId);
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 30);

  const approvals = await DesignApproval.find({ ...s, createdAt: { $gte: weekAgo } }).lean();
  const members = await loadMembers(tenantId, workspaceId);

  const approved = approvals.filter((a) => APPROVED_STATUSES.includes(a.status));
  const rejected = approvals.filter((a) => REJECTED_STATUSES.includes(a.status));
  const pending = approvals.filter((a) => PENDING_STATUSES.includes(a.status));
  const revisions = approvals.filter((a) => REVISION_STATUSES.includes(a.status));

  const turnaroundMs = approved
    .filter((a) => a.reviewedAt && a.createdAt)
    .map((a) => new Date(a.reviewedAt) - new Date(a.createdAt));
  const avgTurnaroundH =
    turnaroundMs.length > 0
      ? Math.round((turnaroundMs.reduce((s, v) => s + v, 0) / turnaroundMs.length / 3600000) * 10) / 10
      : 0;

  const byReviewer = {};
  for (const m of members) {
    byReviewer[m.userId] = { name: m.name, reviewed: 0, approved: 0 };
  }
  for (const a of approved) {
    const rid = a.reviewerId ? String(a.reviewerId) : "unassigned";
    if (!byReviewer[rid]) byReviewer[rid] = { name: "PM", reviewed: 0, approved: 0 };
    byReviewer[rid].reviewed += 1;
    byReviewer[rid].approved += 1;
  }

  const byDay = {};
  for (const a of approvals) {
    const k = new Date(a.createdAt).toISOString().slice(0, 10);
    if (!byDay[k]) byDay[k] = { submitted: 0, approved: 0 };
    byDay[k].submitted += 1;
    if (APPROVED_STATUSES.includes(a.status)) byDay[k].approved += 1;
  }

  const clientItems = approvals.filter((a) => a.clientStatus && a.clientStatus !== "none");
  const clientApproved = clientItems.filter((a) => a.clientStatus === "approved").length;

  return {
    stats: {
      pending: pending.length,
      approved: approved.length,
      rejected: rejected.length,
      revisionsRequested: revisions.length,
      avgTurnaroundHours: avgTurnaroundH,
      revisionRate: approvals.length ? Math.round((revisions.length / approvals.length) * 100) : 0,
      clientApprovalRate: clientItems.length
        ? Math.round((clientApproved / clientItems.length) * 100)
        : 0,
      avgRevisionCycles:
        approvals.length > 0
          ? Math.round(
              (approvals.reduce((sum, a) => sum + (a.revisionNumber ?? 1), 0) / approvals.length) * 10
            ) / 10
          : 0,
    },
    charts: {
      approvalTrends: Object.entries(byDay).map(([label, v]) => ({
        label,
        submitted: v.submitted,
        approved: v.approved,
      })),
      revisionsOverTime: Object.entries(byDay).map(([label]) => ({
        label,
        value: revisions.filter((r) => new Date(r.updatedAt).toISOString().slice(0, 10) === label).length,
      })),
      reviewerWorkload: Object.values(byReviewer).map((r) => ({
        label: r.name.split(" ")[0] || r.name,
        value: r.reviewed,
      })),
    },
  };
}

/** Called from graphic designer submit — mirrors into unified PM queue */
export async function createApprovalFromDesignerSubmit(tenantId, workspaceId, userId, designerApproval) {
  const subjectId = String(designerApproval.id ?? designerApproval._id);
  const existing = await DesignApproval.findOne({
    ...scope(tenantId, workspaceId),
    subjectType: "designer_approval",
    subjectId,
  });
  if (existing) return mapId(existing);

  const approval = await DesignApproval.create({
    ...scope(tenantId, workspaceId),
    projectId: designerApproval.projectId,
    taskId: designerApproval.taskId,
    subjectType: "designer_approval",
    subjectId,
    title: designerApproval.title,
    description: designerApproval.notes ?? "",
    status: "under_review",
    createdBy: designerApproval.submittedBy ?? userId,
    creatorRole: "graphic_designer",
    legacySource: "DesignDesignerApproval",
    approvalHistory: [
      {
        action: "submitted",
        by: userId,
        at: new Date(),
        note: designerApproval.notes ?? "",
        fromStatus: "",
        toStatus: "under_review",
      },
    ],
  });

  const members = await loadMembers(tenantId, workspaceId);
  for (const pm of members.filter((m) => ["project_manager", "administrator"].includes(m.persona))) {
    await notifyUser({
      tenantId,
      workspaceId,
      userId: pm.userId,
      type: "approval",
      title: "New designer submission",
      body: approval.title,
      linkId: String(approval._id),
    });
  }

  return mapId(approval);
}
