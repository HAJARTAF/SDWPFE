import { DesignProject } from "../../models/DesignProject.js";
import { DesignList } from "../../models/DesignList.js";
import { DesignTask } from "../../models/DesignTask.js";
import { DesignCampaign } from "../../models/DesignCampaign.js";
import { DesignFile } from "../../models/DesignFile.js";
import { DesignApproval } from "../../models/DesignApproval.js";
import { DesignActivityLog } from "../../models/DesignActivityLog.js";
import {
  scope,
  mapId,
  slugify,
  uniqueProjectCode,
  asObjectId,
} from "./utils.js";
import { logDesignActivity, notifyDesignUsers, projectStakeholderIds } from "./sync.js";

const DEFAULT_LISTS = [
  { name: "Brief", statusGroup: "todo", order: 0 },
  { name: "In Progress", statusGroup: "in_progress", order: 1 },
  { name: "Client Review", statusGroup: "review", order: 2 },
  { name: "Approved", statusGroup: "done", order: 3 },
];

export async function ensureProjectLists(tenantId, workspaceId, projectId) {
  const pid = asObjectId(projectId);
  const existing = await DesignList.countDocuments({ ...scope(tenantId, workspaceId), projectId: pid });
  if (existing > 0) return;
  await DesignList.insertMany(
    DEFAULT_LISTS.map((l) => ({ ...scope(tenantId, workspaceId), projectId: pid, ...l }))
  );
}

function normalizeProjectInput(body) {
  const title = body.title ?? body.name;
  const name = title?.trim() || body.name?.trim();
  if (!name) throw Object.assign(new Error("Project title is required"), { status: 400 });
  return {
    name,
    title: name,
    description: body.description ?? "",
    category: body.category ?? "other",
    projectType: body.projectType ?? body.category ?? "full_agency",
    status: body.status ?? "planning",
    priority: body.priority ?? "medium",
    budget: Number(body.budget) || 0,
    startDate: body.startDate ? new Date(body.startDate) : undefined,
    dueDate: body.deadline ? new Date(body.deadline) : body.dueDate ? new Date(body.dueDate) : undefined,
    deadline: body.deadline ? new Date(body.deadline) : body.dueDate ? new Date(body.dueDate) : undefined,
    estimatedHours: Number(body.estimatedHours) || 0,
    completionPercentage: Number(body.completionPercentage ?? body.progress) || 0,
    progress: Number(body.completionPercentage ?? body.progress) || 0,
    tags: body.tags ?? [],
    clientId: body.clientId ? asObjectId(body.clientId) : undefined,
    teamLeaderId: body.teamLeaderId
      ? asObjectId(body.teamLeaderId)
      : body.projectManagerId
        ? asObjectId(body.projectManagerId)
        : undefined,
    projectManagerId: body.projectManagerId ? asObjectId(body.projectManagerId) : undefined,
    marketingManagerId: body.marketingManagerId ? asObjectId(body.marketingManagerId) : undefined,
    creativeManagerIds: (body.creativeManagerIds ?? body.designerIds ?? body.graphicDesignerIds ?? [])
      .map(asObjectId)
      .filter(Boolean),
    designerIds: (body.designerIds ?? body.graphicDesignerIds ?? []).map(asObjectId).filter(Boolean),
    visibility: body.visibility ?? "team",
    attachments: body.attachments ?? [],
  };
}

export async function createProject(tenantId, workspaceId, userId, body) {
  const data = normalizeProjectInput(body);
  const projectCode = body.projectCode?.trim() || (await uniqueProjectCode(workspaceId, data.name));
  const slug = body.slug?.trim() || slugify(`${data.name}-${projectCode}`);

  const doc = await DesignProject.create({
    ...scope(tenantId, workspaceId),
    ...data,
    projectCode,
    slug,
    graphicDesignerIds: data.designerIds,
    createdBy: userId,
    updatedBy: userId,
  });

  await ensureProjectLists(tenantId, workspaceId, doc._id);

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "project_created",
    entityType: "project",
    entityId: doc._id,
    projectId: doc._id,
    newData: mapId(doc),
  });

  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: projectStakeholderIds(doc).filter((id) => id !== String(userId)),
    type: "workflow_update",
    title: "New project created",
    message: `${data.name} was created`,
    entityType: "project",
    entityId: doc._id,
    projectId: doc._id,
  });

  return mapId(doc);
}

export async function updateProject(tenantId, workspaceId, userId, projectId, body) {
  const pid = asObjectId(projectId);
  const prev = await DesignProject.findOne({ _id: pid, ...scope(tenantId, workspaceId) });
  if (!prev) throw Object.assign(new Error("Project not found"), { status: 404 });

  const patch = { updatedBy: userId };
  if (body.title != null || body.name != null) {
    const name = (body.title ?? body.name).trim();
    patch.name = name;
    patch.title = name;
    if (!body.slug) patch.slug = slugify(name);
  }
  const fields = [
    "description", "category", "status", "priority", "budget", "tags", "visibility",
    "estimatedHours", "completionPercentage", "progress", "clientId", "projectManagerId",
    "teamLeaderId", "marketingManagerId", "attachments", "linkedCampaignIds", "linkedTaskIds",
  ];
  for (const f of fields) {
    if (body[f] !== undefined) patch[f] = body[f];
  }
  if (body.deadline != null || body.dueDate != null) {
    const d = body.deadline ?? body.dueDate;
    patch.deadline = d ? new Date(d) : null;
    patch.dueDate = patch.deadline;
  }
  if (body.startDate != null) patch.startDate = body.startDate ? new Date(body.startDate) : null;
  if (body.designerIds != null) {
    patch.designerIds = body.designerIds.map(asObjectId).filter(Boolean);
    patch.graphicDesignerIds = patch.designerIds;
    patch.creativeManagerIds = patch.designerIds;
  }
  if (body.creativeManagerIds != null) {
    patch.creativeManagerIds = body.creativeManagerIds.map(asObjectId).filter(Boolean);
    if (!body.designerIds) {
      patch.designerIds = patch.creativeManagerIds;
      patch.graphicDesignerIds = patch.creativeManagerIds;
    }
  }
  if (body.assignedUsers != null) {
    patch.assignedUsers = body.assignedUsers.map(asObjectId).filter(Boolean);
  }

  const doc = await DesignProject.findOneAndUpdate(
    { _id: pid, ...scope(tenantId, workspaceId) },
    { $set: patch },
    { new: true }
  );

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "project_updated",
    entityType: "project",
    entityId: pid,
    projectId: pid,
    previousData: mapId(prev),
    newData: mapId(doc),
  });

  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: projectStakeholderIds(doc),
    type: "workflow_update",
    title: "Project updated",
    message: `${doc.name} was updated`,
    entityType: "project",
    entityId: pid,
    projectId: pid,
  });

  return mapId(doc);
}

export async function deleteProject(tenantId, workspaceId, userId, projectId) {
  return archiveProject(tenantId, workspaceId, userId, projectId);
}

export async function archiveProject(tenantId, workspaceId, userId, projectId) {
  const pid = asObjectId(projectId);
  const doc = await DesignProject.findOneAndUpdate(
    { _id: pid, ...scope(tenantId, workspaceId) },
    { $set: { archived: true, archivedAt: new Date(), status: "archived", updatedBy: userId } },
    { new: true }
  );
  if (!doc) throw Object.assign(new Error("Project not found"), { status: 404 });

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "project_archived",
    entityType: "project",
    entityId: pid,
    projectId: pid,
    newData: mapId(doc),
  });

  return mapId(doc);
}

export async function assignUsers(tenantId, workspaceId, userId, projectId, body) {
  const patch = {};
  if (body.projectManagerId != null) patch.projectManagerId = asObjectId(body.projectManagerId);
  if (body.teamLeaderId != null) patch.teamLeaderId = asObjectId(body.teamLeaderId);
  if (body.marketingManagerId != null) patch.marketingManagerId = asObjectId(body.marketingManagerId);
  if (body.creativeManagerIds != null) {
    patch.creativeManagerIds = body.creativeManagerIds.map(asObjectId).filter(Boolean);
  }
  if (body.designerIds != null) {
    patch.designerIds = body.designerIds.map(asObjectId).filter(Boolean);
    patch.graphicDesignerIds = patch.designerIds;
    if (!body.creativeManagerIds) patch.creativeManagerIds = patch.designerIds;
  }
  if (body.clientId != null) patch.clientId = asObjectId(body.clientId);
  if (body.memberIds != null) patch.memberIds = body.memberIds.map(asObjectId).filter(Boolean);
  if (body.assignedUsers != null) patch.assignedUsers = body.assignedUsers.map(asObjectId).filter(Boolean);
  return updateProject(tenantId, workspaceId, userId, projectId, patch);
}

export async function listProjects(tenantId, workspaceId, { archived = false, userId } = {}) {
  if (userId) {
    const { ensureDesignFoundationSeed } = await import("./seed.js");
    await ensureDesignFoundationSeed({ tenantId, workspaceId, userId });
  }
  const q = { ...scope(tenantId, workspaceId), archived: archived === true || archived === "true" };
  const rows = await DesignProject.find(q).sort({ updatedAt: -1 }).lean();
  return rows.map((r) => mapId({ ...r, _id: r._id }));
}

export async function fetchProjectDetail(tenantId, workspaceId, projectId) {
  const pid = asObjectId(projectId);
  const project = await DesignProject.findOne({ _id: pid, ...scope(tenantId, workspaceId) });
  if (!project) throw Object.assign(new Error("Project not found"), { status: 404 });

  const [tasks, files, approvals, campaigns, activity] = await Promise.all([
    DesignTask.find({ projectId: pid, ...scope(tenantId, workspaceId) }).sort({ order: 1 }).lean(),
    DesignFile.find({ projectId: pid, ...scope(tenantId, workspaceId) }).sort({ createdAt: -1 }).lean(),
    DesignApproval.find({ projectId: pid, ...scope(tenantId, workspaceId) }).sort({ updatedAt: -1 }).limit(50).lean(),
    DesignCampaign.find({
      ...scope(tenantId, workspaceId),
      $or: [{ projectId: pid }, { linkedProjectId: pid }],
    }).lean(),
    DesignActivityLog.find({ projectId: pid, ...scope(tenantId, workspaceId) }).sort({ createdAt: -1 }).limit(80).lean(),
  ]);

  return {
    project: mapId(project),
    tasks: tasks.map((t) => mapId({ ...t, _id: t._id })),
    files: files.map((f) => mapId({ ...f, _id: f._id })),
    approvals: approvals.map((a) => mapId({ ...a, _id: a._id })),
    campaigns: campaigns.map((c) => mapId({ ...c, _id: c._id })),
    activity: activity.map((a) => mapId({ ...a, _id: a._id })),
  };
}

export async function fetchProjectAnalytics(tenantId, workspaceId, projectId) {
  const pid = asObjectId(projectId);
  const s = scope(tenantId, workspaceId);
  const [project, taskStats, fileCount, pendingApprovals] = await Promise.all([
    DesignProject.findOne({ _id: pid, ...s }).lean(),
    DesignTask.aggregate([
      { $match: { ...s, projectId: pid } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          trackedHours: { $sum: "$trackedHours" },
        },
      },
    ]),
    DesignFile.countDocuments({ projectId: pid, ...s }),
    DesignApproval.countDocuments({
      projectId: pid,
      ...s,
      status: { $in: ["submitted", "under_review", "client_review", "changes_requested"] },
    }),
  ]);

  if (!project) throw Object.assign(new Error("Project not found"), { status: 404 });

  const byStatus = Object.fromEntries(taskStats.map((r) => [r._id, r.count]));
  const totalTasks = taskStats.reduce((n, r) => n + r.count, 0);
  const done = byStatus.done ?? 0;
  const trackedHours = taskStats.reduce((n, r) => n + (r.trackedHours ?? 0), 0);

  return {
    projectId: String(pid),
    completionPercentage: project.completionPercentage ?? project.progress ?? 0,
    totalTasks,
    tasksByStatus: byStatus,
    doneTasks: done,
    openTasks: totalTasks - done,
    trackedHours,
    fileCount,
    pendingApprovals,
    budget: project.budget ?? 0,
    estimatedHours: project.estimatedHours ?? 0,
  };
}
