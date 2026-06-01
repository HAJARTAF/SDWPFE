import { DesignTask } from "../../models/DesignTask.js";
import { DesignProject } from "../../models/DesignProject.js";
import { DesignList } from "../../models/DesignList.js";
import { DesignComment } from "../../models/DesignComment.js";
import { DesignApproval } from "../../models/DesignApproval.js";
import { scope, mapId, asObjectId } from "./utils.js";
import { logDesignActivity, notifyDesignUsers, projectStakeholderIds } from "./sync.js";
import { ensureProjectLists } from "./projectService.js";

async function defaultListId(tenantId, workspaceId, projectId, status = "todo") {
  await ensureProjectLists(tenantId, workspaceId, projectId);
  const list = await DesignList.findOne({
    ...scope(tenantId, workspaceId),
    projectId: asObjectId(projectId),
    statusGroup: status === "in_progress" ? "in_progress" : status === "done" ? "done" : status === "review" ? "review" : "todo",
  }).sort({ order: 1 });
  return list?._id;
}

export async function listTasks(tenantId, workspaceId, { projectId, status, assignedTo } = {}) {
  const q = { ...scope(tenantId, workspaceId) };
  if (projectId) q.projectId = asObjectId(projectId);
  if (status) q.status = status;
  if (assignedTo) {
    q.$or = [{ assignedTo: asObjectId(assignedTo) }, { assigneeIds: asObjectId(assignedTo) }];
  }
  const rows = await DesignTask.find(q).sort({ order: 1, createdAt: -1 }).lean();
  return rows.map((r) => mapId({ ...r, _id: r._id }));
}

export async function createTask(tenantId, workspaceId, userId, body) {
  const projectId = asObjectId(body.projectId);
  if (!projectId) throw Object.assign(new Error("projectId is required"), { status: 400 });

  const project = await DesignProject.findOne({ _id: projectId, ...scope(tenantId, workspaceId) });
  if (!project) throw Object.assign(new Error("Project not found"), { status: 404 });

  const listId = body.listId ? asObjectId(body.listId) : await defaultListId(tenantId, workspaceId, projectId, body.status);
  const assignedTo = body.assignedTo ? asObjectId(body.assignedTo) : null;

  const doc = await DesignTask.create({
    ...scope(tenantId, workspaceId),
    projectId,
    listId,
    title: body.title?.trim(),
    description: body.description ?? "",
    assignedTo,
    assigneeIds: assignedTo ? [assignedTo] : (body.assigneeIds ?? []).map(asObjectId).filter(Boolean),
    createdBy: userId,
    roleType: body.roleType ?? "general",
    priority: body.priority ?? "medium",
    status: body.status ?? "todo",
    labels: body.labels ?? [],
    startDate: body.startDate ? new Date(body.startDate) : undefined,
    dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
    estimatedHours: Number(body.estimatedHours) || 0,
    dependencies: (body.dependencies ?? []).map(asObjectId).filter(Boolean),
    approvalStatus: body.approvalStatus ?? "none",
  });

  await DesignProject.updateOne(
    { _id: projectId },
    { $addToSet: { linkedTaskIds: doc._id } }
  );

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "task_created",
    entityType: "task",
    entityId: doc._id,
    projectId,
    newData: mapId(doc),
  });

  const notifyIds = [
    ...(assignedTo ? [String(assignedTo)] : []),
    ...projectStakeholderIds(project).filter((id) => id !== String(userId)),
  ];
  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: notifyIds,
    type: "task_assigned",
    title: "New task",
    message: body.title,
    entityType: "task",
    entityId: doc._id,
    projectId,
  });

  return mapId(doc);
}

export async function updateTask(tenantId, workspaceId, userId, taskId, body) {
  const tid = asObjectId(taskId);
  const prev = await DesignTask.findOne({ _id: tid, ...scope(tenantId, workspaceId) });
  if (!prev) throw Object.assign(new Error("Task not found"), { status: 404 });

  const patch = {};
  const allowed = [
    "title", "description", "priority", "status", "labels", "estimatedHours", "trackedHours",
    "approvalStatus", "roleType", "dependencies", "revisionCount",
  ];
  for (const f of allowed) {
    if (body[f] !== undefined) patch[f] = body[f];
  }
  if (body.startDate != null) patch.startDate = body.startDate ? new Date(body.startDate) : null;
  if (body.dueDate != null) patch.dueDate = body.dueDate ? new Date(body.dueDate) : null;
  if (body.assignedTo != null) {
    patch.assignedTo = asObjectId(body.assignedTo);
    patch.assigneeIds = patch.assignedTo ? [patch.assignedTo] : [];
  }
  if (body.status === "done") patch.completedAt = new Date();

  const doc = await DesignTask.findOneAndUpdate(
    { _id: tid, ...scope(tenantId, workspaceId) },
    { $set: patch },
    { new: true }
  );

  const project = await DesignProject.findById(doc.projectId).lean();

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "task_updated",
    entityType: "task",
    entityId: tid,
    projectId: doc.projectId,
    previousData: mapId(prev),
    newData: mapId(doc),
  });

  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: projectStakeholderIds(project),
    type: "workflow_update",
    title: "Task updated",
    message: doc.title,
    entityType: "task",
    entityId: tid,
    projectId: doc.projectId,
  });

  return mapId(doc);
}

export async function moveTaskStatus(tenantId, workspaceId, userId, taskId, { status, listId }) {
  const body = { status };
  if (listId) body.listId = listId;
  const tid = asObjectId(taskId);
  if (listId) {
    await DesignTask.updateOne(
      { _id: tid, ...scope(tenantId, workspaceId) },
      { $set: { listId: asObjectId(listId) } }
    );
  }
  return updateTask(tenantId, workspaceId, userId, taskId, body);
}

export async function assignTask(tenantId, workspaceId, userId, taskId, { assignedTo, assigneeIds }) {
  return updateTask(tenantId, workspaceId, userId, taskId, { assignedTo, assigneeIds });
}

export async function commentTask(tenantId, workspaceId, userId, taskId, { content, mentions, attachments }) {
  const tid = asObjectId(taskId);
  const task = await DesignTask.findOne({ _id: tid, ...scope(tenantId, workspaceId) });
  if (!task) throw Object.assign(new Error("Task not found"), { status: 404 });

  const comment = await DesignComment.create({
    ...scope(tenantId, workspaceId),
    taskId: tid,
    projectId: task.projectId,
    authorId: userId,
    content: content?.trim(),
    mentions: (mentions ?? []).map(asObjectId).filter(Boolean),
    attachments: attachments ?? [],
  });

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "comment_added",
    entityType: "comment",
    entityId: comment._id,
    projectId: task.projectId,
    newData: mapId(comment),
  });

  const project = await DesignProject.findById(task.projectId).lean();
  const mentionIds = (mentions ?? []).map(String);
  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: [...mentionIds, ...projectStakeholderIds(project)].filter((id) => id !== String(userId)),
    type: "message",
    title: "New comment on task",
    message: content?.slice(0, 120),
    entityType: "task",
    entityId: tid,
    projectId: task.projectId,
  });

  return mapId(comment);
}

export async function requestApproval(tenantId, workspaceId, userId, taskId, body) {
  const tid = asObjectId(taskId);
  const task = await DesignTask.findOne({ _id: tid, ...scope(tenantId, workspaceId) });
  if (!task) throw Object.assign(new Error("Task not found"), { status: 404 });

  const approval = await DesignApproval.create({
    ...scope(tenantId, workspaceId),
    projectId: task.projectId,
    taskId: tid,
    entityType: "task",
    entityId: tid,
    subjectType: "task",
    subjectId: String(tid),
    title: body.title ?? `Approval: ${task.title}`,
    description: body.description ?? "",
    status: "under_review",
    requestedBy: userId,
    createdBy: userId,
    reviewerId: body.reviewerId ? asObjectId(body.reviewerId) : undefined,
    approvalType: body.approvalType ?? "internal",
  });

  await DesignTask.updateOne({ _id: tid }, { $set: { approvalStatus: "pending" } });

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "approval_requested",
    entityType: "approval",
    entityId: approval._id,
    projectId: task.projectId,
    newData: mapId(approval),
  });

  if (body.reviewerId) {
    await notifyDesignUsers({
      tenantId,
      workspaceId,
      userIds: [String(body.reviewerId)],
      type: "approval",
      title: "Approval requested",
      message: task.title,
      entityType: "approval",
      entityId: approval._id,
      projectId: task.projectId,
    });
  }

  return mapId(approval);
}
