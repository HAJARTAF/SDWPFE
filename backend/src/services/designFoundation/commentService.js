import { DesignComment } from "../../models/DesignComment.js";
import { DesignProject } from "../../models/DesignProject.js";
import { scope, mapId, asObjectId } from "./utils.js";
import { logDesignActivity, notifyDesignUsers, projectStakeholderIds } from "./sync.js";

export async function listComments(tenantId, workspaceId, { projectId, taskId, fileId } = {}) {
  const q = { ...scope(tenantId, workspaceId) };
  if (projectId) q.projectId = asObjectId(projectId);
  if (taskId) q.taskId = asObjectId(taskId);
  if (fileId) q.fileId = asObjectId(fileId);
  const rows = await DesignComment.find(q).sort({ createdAt: -1 }).lean();
  return rows.map((r) => mapId({ ...r, _id: r._id }));
}

export async function createComment(tenantId, workspaceId, userId, body) {
  const comment = await DesignComment.create({
    ...scope(tenantId, workspaceId),
    projectId: body.projectId ? asObjectId(body.projectId) : undefined,
    taskId: body.taskId ? asObjectId(body.taskId) : undefined,
    fileId: body.fileId ? asObjectId(body.fileId) : undefined,
    authorId: userId,
    content: body.content?.trim(),
    mentions: (body.mentions ?? []).map(asObjectId).filter(Boolean),
    attachments: body.attachments ?? [],
  });

  let project = null;
  if (body.projectId) {
    project = await DesignProject.findById(body.projectId).lean();
  } else if (body.taskId) {
    const { DesignTask } = await import("../../models/DesignTask.js");
    const task = await DesignTask.findById(body.taskId).select("projectId").lean();
    if (task?.projectId) project = await DesignProject.findById(task.projectId).lean();
  }

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "comment_created",
    entityType: "comment",
    entityId: comment._id,
    projectId: comment.projectId,
    newData: mapId(comment),
  });

  const mentionIds = (body.mentions ?? []).map(String);
  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: [...mentionIds, ...(project ? projectStakeholderIds(project) : [])].filter(
      (id) => id !== String(userId)
    ),
    type: "message",
    title: "New comment",
    message: body.content?.slice(0, 120),
    entityType: "comment",
    entityId: comment._id,
    projectId: comment.projectId,
  });

  return mapId(comment);
}

export async function updateComment(tenantId, workspaceId, userId, commentId, { content }) {
  const cid = asObjectId(commentId);
  const doc = await DesignComment.findOne({ _id: cid, ...scope(tenantId, workspaceId), authorId: userId });
  if (!doc) throw Object.assign(new Error("Comment not found"), { status: 404 });

  doc.content = content?.trim();
  doc.edited = true;
  doc.editedAt = new Date();
  await doc.save();
  return mapId(doc);
}
