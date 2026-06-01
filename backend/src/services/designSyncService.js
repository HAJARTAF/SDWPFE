import mongoose from "mongoose";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { DesignNotification } from "../models/DesignNotification.js";
import { DesignProjectActivity } from "../models/DesignProjectActivity.js";
import { DesignCalendarEvent } from "../models/DesignCalendarEvent.js";

function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

function asObjectId(id) {
  if (!id) return null;
  const str = String(id);
  return mongoose.Types.ObjectId.isValid(str) ? new mongoose.Types.ObjectId(str) : null;
}

export async function createDesignNotification({
  tenantId,
  workspaceId,
  userId,
  type,
  title,
  body,
  message,
  linkKind,
  linkId,
  relatedEntity,
  read,
}) {
  if (!userId) return null;
  const text = message ?? body ?? "";
  return DesignNotification.create({
    tenantId,
    workspaceId,
    userId,
    recipientId: userId,
    type,
    title,
    body: text,
    message: text,
    linkKind: linkKind ?? relatedEntity?.entityType ?? "",
    linkId: linkId ?? relatedEntity?.entityId ?? "",
    relatedEntity: relatedEntity ?? {
      entityType: linkKind ?? "",
      entityId: linkId ?? "",
      projectId: "",
    },
    read: read ?? false,
  });
}

export async function notifyUsers(payload, userIds) {
  const ids = [...new Set((userIds ?? []).filter(Boolean).map(String))];
  if (!ids.length) return 0;
  await Promise.all(
    ids.map((uid) => createDesignNotification({ ...payload, userId: uid }))
  );
  return ids.length;
}

export async function notifyWorkspaceRoles(
  { tenantId, workspaceId, type, title, body, linkKind, linkId },
  roles
) {
  const roleList = [...new Set((roles ?? []).filter(Boolean))];
  if (!roleList.length) return 0;
  const accesses = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId,
    workspaceRole: { $in: roleList },
  })
    .select("userId")
    .lean();
  const userIds = accesses.map((a) => String(a.userId));
  return notifyUsers({ tenantId, workspaceId, type, title, body, linkKind, linkId }, userIds);
}

export async function recordDesignActivity({
  tenantId,
  workspaceId,
  actorId,
  projectId,
  taskId,
  type,
  title,
  body,
  metadata,
}) {
  return DesignProjectActivity.create({
    ...scope(tenantId, workspaceId),
    actorId,
    projectId: projectId ? asObjectId(projectId) : undefined,
    taskId: taskId ? asObjectId(taskId) : undefined,
    type,
    title,
    body: body ?? "",
    metadata: metadata ?? {},
  });
}

/**
 * Ensure a single project-level timeline event exists (create or update).
 * Used for project start/due updates so calendars stay synchronized.
 */
export async function upsertProjectTimelineEvent({
  tenantId,
  workspaceId,
  projectId,
  title,
  startAt,
  endAt,
  createdBy,
}) {
  if (!projectId || (!startAt && !endAt)) return null;
  const pid = asObjectId(projectId);
  if (!pid) return null;

  const s = scope(tenantId, workspaceId);
  const event = await DesignCalendarEvent.findOneAndUpdate(
    { ...s, projectId: pid, eventType: "deadline", title },
    {
      $set: {
        startAt: startAt ?? endAt,
        endAt: endAt ?? startAt ?? new Date(),
        audience: "all",
        createdBy: createdBy ? asObjectId(createdBy) : undefined,
      },
    },
    { upsert: true, new: true }
  );
  return event?.toJSON ? event.toJSON() : event;
}

/**
 * Create/update a task due-date event (optional). This keeps calendar aligned with tasks.
 * If task has no due date, caller should decide whether to delete an existing event.
 */
export async function upsertTaskDueEvent({
  tenantId,
  workspaceId,
  projectId,
  taskId,
  title,
  dueAt,
  createdBy,
  audience = "all",
}) {
  if (!taskId || !dueAt) return null;
  const tid = asObjectId(taskId);
  if (!tid) return null;

  const s = scope(tenantId, workspaceId);
  const event = await DesignCalendarEvent.findOneAndUpdate(
    {
      ...s,
      taskId: tid,
      eventType: "task_due",
    },
    {
      $set: {
        projectId: projectId ? asObjectId(projectId) : undefined,
        title,
        startAt: dueAt,
        endAt: dueAt,
        audience,
        createdBy: createdBy ? asObjectId(createdBy) : undefined,
      },
    },
    { upsert: true, new: true }
  );
  return event?.toJSON ? event.toJSON() : event;
}

