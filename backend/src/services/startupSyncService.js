import mongoose from "mongoose";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { StartupNotification } from "../models/StartupNotification.js";
import { StartupActivityLog } from "../models/StartupActivityLog.js";
import { StartupSprint } from "../models/StartupSprint.js";
import { StartupTask } from "../models/StartupTask.js";

export function scope(tenantId, workspaceId) {
  return { tenantId, workspaceId };
}

export async function createStartupNotification({
  tenantId,
  workspaceId,
  userId,
  type,
  title,
  body,
  linkKind,
  linkId,
}) {
  if (!userId) return null;
  return StartupNotification.create({
    tenantId,
    workspaceId,
    userId,
    type,
    title,
    body: body ?? "",
    linkKind: linkKind ?? "",
    linkId: linkId ? String(linkId) : "",
  });
}

export async function notifyUsers(payload, userIds) {
  const ids = [...new Set((userIds ?? []).filter(Boolean).map(String))];
  if (!ids.length) return 0;
  await Promise.all(ids.map((uid) => createStartupNotification({ ...payload, userId: uid })));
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

export async function recordStartupActivity({
  tenantId,
  workspaceId,
  projectId,
  actorId,
  type,
  title,
  body,
  metadata,
}) {
  return StartupActivityLog.create({
    tenantId,
    workspaceId,
    projectId: projectId || undefined,
    actorId,
    type,
    title,
    body: body ?? "",
    metadata: metadata ?? {},
  });
}

export async function recomputeSprintMetrics(sprintId, tenantId, workspaceId) {
  const sprint = await StartupSprint.findOne({ _id: sprintId, ...scope(tenantId, workspaceId) });
  if (!sprint) return null;

  const tasks = await StartupTask.find({
    _id: { $in: sprint.tasks ?? [] },
    ...scope(tenantId, workspaceId),
  }).lean();

  const done = tasks.filter((t) => t.status === "done");
  sprint.velocity = done.length;

  const remaining = tasks.filter((t) => t.status !== "done").length;
  const point = {
    date: new Date(),
    remainingPoints: remaining,
    completedPoints: done.length,
  };
  const burndown = [...(sprint.burndownData ?? [])];
  const dayKey = point.date.toISOString().slice(0, 10);
  const idx = burndown.findIndex((b) => b.date && new Date(b.date).toISOString().slice(0, 10) === dayKey);
  if (idx >= 0) burndown[idx] = point;
  else burndown.push(point);
  sprint.burndownData = burndown.slice(-30);
  await sprint.save();
  return sprint;
}

export function getStartupPersona(workspaceRole) {
  switch (workspaceRole) {
    case "owner":
    case "admin":
      return "founder";
    case "manager":
      return "product_manager";
    case "member":
      return "developer";
    case "viewer":
      return "investor";
    default:
      return "developer";
  }
}

export function isInvestorRole(workspaceRole) {
  return workspaceRole === "viewer";
}
