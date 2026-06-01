import { DesignDailyWorkflow } from "../../models/DesignDailyWorkflow.js";
import { DesignTask } from "../../models/DesignTask.js";
import { DesignActivityLog } from "../../models/DesignActivityLog.js";
import { scope, mapId, asObjectId, startOfUtcDay } from "./utils.js";
import { logDesignActivity, notifyDesignUsers } from "./sync.js";

export async function createDailyLog(tenantId, workspaceId, userId, body) {
  const date = startOfUtcDay(body.date ? new Date(body.date) : new Date());
  const projectId = body.projectId ? asObjectId(body.projectId) : undefined;

  const doc = await DesignDailyWorkflow.findOneAndUpdate(
    {
      ...scope(tenantId, workspaceId),
      userId,
      projectId: projectId ?? null,
      date,
    },
    {
      $set: {
        completedTasks: (body.completedTasks ?? []).map(asObjectId).filter(Boolean),
        inProgressTasks: (body.inProgressTasks ?? []).map(asObjectId).filter(Boolean),
        blockers: body.blockers ?? [],
        workedHours: Number(body.workedHours) || 0,
        progressPercentage: Number(body.progressPercentage) || 0,
        notes: body.notes ?? "",
      },
      $setOnInsert: {
        ...scope(tenantId, workspaceId),
        userId,
        projectId,
        date,
      },
    },
    { upsert: true, new: true }
  );

  await logDesignActivity({
    tenantId,
    workspaceId,
    actorId: userId,
    action: "daily_workflow_logged",
    entityType: "workflow",
    entityId: doc._id,
    projectId,
    newData: mapId(doc),
  });

  await notifyDesignUsers({
    tenantId,
    workspaceId,
    userIds: [], // PM notifications handled via team fetch; optional broadcast later
    type: "daily_report",
    title: "Daily workflow updated",
    message: body.notes?.slice(0, 80) ?? "Progress logged",
    entityType: "workflow",
    entityId: doc._id,
    projectId,
  });

  return mapId(doc);
}

export async function fetchTeamWorkflow(tenantId, workspaceId, { date, projectId } = {}) {
  const day = startOfUtcDay(date ? new Date(date) : new Date());
  const q = { ...scope(tenantId, workspaceId), date: day };
  if (projectId) q.projectId = asObjectId(projectId);
  const rows = await DesignDailyWorkflow.find(q).sort({ updatedAt: -1 }).lean();
  return rows.map((r) => mapId({ ...r, _id: r._id }));
}

export async function fetchUserActivity(tenantId, workspaceId, { userId, limit = 50 } = {}) {
  const q = { ...scope(tenantId, workspaceId) };
  if (userId) q.actorId = asObjectId(userId);
  const rows = await DesignActivityLog.find(q).sort({ createdAt: -1 }).limit(limit).lean();
  return rows.map((r) => mapId({ ...r, _id: r._id }));
}

export async function fetchUserDailyLogs(tenantId, workspaceId, userId, { from, to } = {}) {
  const q = { ...scope(tenantId, workspaceId), userId: asObjectId(userId) };
  if (from || to) {
    q.date = {};
    if (from) q.date.$gte = startOfUtcDay(new Date(from));
    if (to) q.date.$lte = startOfUtcDay(new Date(to));
  }
  const rows = await DesignDailyWorkflow.find(q).sort({ date: -1 }).lean();
  return rows.map((r) => mapId({ ...r, _id: r._id }));
}
