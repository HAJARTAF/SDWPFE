import {
  createDesignNotification,
  notifyUsers,
  recordDesignActivity,
} from "../designSyncService.js";
import { DesignActivityLog } from "../../models/DesignActivityLog.js";
import { DesignProject } from "../../models/DesignProject.js";
import { asObjectId, scope } from "./utils.js";

export async function logDesignActivity({
  tenantId,
  workspaceId,
  actorId,
  action,
  entityType,
  entityId,
  projectId,
  previousData,
  newData,
}) {
  const eid = asObjectId(entityId);
  if (!eid) return null;

  const entry = await DesignActivityLog.create({
    ...scope(tenantId, workspaceId),
    actorId,
    action,
    entityType,
    entityId: eid,
    projectId: projectId ? asObjectId(projectId) : undefined,
    previousData: previousData ?? null,
    newData: newData ?? null,
  });

  if (projectId) {
    await DesignProject.updateOne(
      { _id: asObjectId(projectId), ...scope(tenantId, workspaceId) },
      {
        $push: {
          activityTimeline: {
            $each: [
              {
                action,
                actorId,
                at: new Date(),
                summary: `${entityType} ${action}`,
              },
            ],
            $slice: -100,
          },
        },
      }
    );
  }

  await recordDesignActivity({
    tenantId,
    workspaceId,
    actorId,
    projectId,
    taskId: entityType === "task" ? entityId : undefined,
    type: action,
    title: action,
    body: "",
    metadata: { entityType, entityId: String(entityId) },
  });

  return entry;
}

export async function notifyDesignUsers({
  tenantId,
  workspaceId,
  userIds,
  type,
  title,
  message,
  entityType,
  entityId,
  projectId,
}) {
  const ids = [...new Set((userIds ?? []).filter(Boolean).map(String))];
  if (!ids.length) return 0;

  await Promise.all(
    ids.map((userId) =>
      createDesignNotification({
        tenantId,
        workspaceId,
        userId,
        type,
        title,
        message: message ?? "",
        relatedEntity: {
          entityType: entityType ?? "",
          entityId: entityId ? String(entityId) : "",
          projectId: projectId ? String(projectId) : "",
        },
      })
    )
  );

  return ids.length;
}

export function projectStakeholderIds(project) {
  if (!project) return [];
  const ids = new Set();
  for (const id of [
    project.teamLeaderId,
    ...(project.creativeManagerIds ?? []),
    project.projectManagerId,
    project.marketingManagerId,
    project.socialMediaManagerId,
    project.createdBy,
    project.updatedBy,
    ...(project.assignedUsers ?? []),
    ...(project.designerIds ?? []),
    ...(project.graphicDesignerIds ?? []),
    ...(project.memberIds ?? []),
    ...(project.clientUserIds ?? []),
    ...(project.clientContactIds ?? []),
  ]) {
    if (id) ids.add(String(id));
  }
  return [...ids];
}

export { createDesignNotification, notifyUsers, recordDesignActivity };
