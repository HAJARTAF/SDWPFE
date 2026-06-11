import mongoose from "mongoose";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { StartupNotification } from "../models/StartupNotification.js";
import { StartupActivityLog } from "../models/StartupActivityLog.js";
import { StartupSprint } from "../models/StartupSprint.js";
import { StartupTask } from "../models/StartupTask.js";
import { StartupRoadmap } from "../models/StartupRoadmap.js";
import { StartupBug } from "../models/StartupBug.js";
import { StartupKPI } from "../models/StartupKPI.js";
import { StartupProject } from "../models/StartupProject.js";
import { StartupTeam } from "../models/StartupTeam.js";
import { ApiError } from "../utils/ApiError.js";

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
  linkProjectId,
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
    linkProjectId: linkProjectId ? String(linkProjectId) : "",
  });
}

export async function notifyUsers(payload, userIds) {
  const ids = [...new Set((userIds ?? []).filter(Boolean).map(String))];
  if (!ids.length) return 0;
  await Promise.all(ids.map((uid) => createStartupNotification({ ...payload, userId: uid })));
  return ids.length;
}

export async function notifyWorkspaceRoles(
  { tenantId, workspaceId, type, title, body, linkKind, linkId, linkProjectId },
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
  return notifyUsers({ tenantId, workspaceId, type, title, body, linkKind, linkId, linkProjectId }, userIds);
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
      return "admin_tenant";
    case "manager":
      return "team_leader";
    case "member":
      return "member";
    case "viewer":
      return "client";
    default:
      return "member";
  }
}

export function isClientRole(workspaceRole) {
  return workspaceRole === "viewer";
}

/** @deprecated use isClientRole */
export const isInvestorRole = isClientRole;

export function isTeamLeaderRole(workspaceRole) {
  return workspaceRole === "manager";
}

export function isAdminTenantRole(workspaceRole) {
  return workspaceRole === "owner" || workspaceRole === "admin";
}

export function canManageStartupWorkspace(workspaceRole) {
  return isAdminTenantRole(workspaceRole) || isTeamLeaderRole(workspaceRole);
}

function workspaceRoleFromReq(req) {
  return req.effectiveAccess?.workspaceRole ?? req.workspaceAccess?.workspaceRole ?? "member";
}

/**
 * Projects a startup member may access:
 * - team-assigned projects when they belong to that team
 * - unassigned-team projects when listed in assignedDevelopers
 */
export async function getMemberAccessibleProjectIds(tenantId, workspaceId, userId) {
  const base = scope(tenantId, workspaceId);
  const teams = await StartupTeam.find({ ...base, memberIds: userId }).select("_id").lean();
  const teamIds = teams.map((t) => t._id);
  const or = [
    {
      archived: false,
      $or: [{ teamId: null }, { teamId: { $exists: false } }],
      assignedDevelopers: userId,
    },
  ];
  if (teamIds.length) {
    or.push({ archived: false, teamId: { $in: teamIds } });
  }
  const rows = await StartupProject.find({ ...base, $or: or }).select("_id").lean();
  return rows.map((r) => r._id);
}

export async function getMemberTeamIds(tenantId, workspaceId, userId) {
  const rows = await StartupTeam.find({ ...scope(tenantId, workspaceId), memberIds: userId })
    .select("_id")
    .lean();
  return rows.map((r) => r._id);
}

export function scopeFilterToProjectIds(filter, projectIds) {
  if (!projectIds?.length) {
    filter.projectId = { $in: [] };
    return;
  }
  if (filter.projectId) {
    const current = filter.projectId;
    const currentId =
      current && typeof current === "object" && current.$in
        ? null
        : String(current);
    if (currentId) {
      const allowed = projectIds.some((id) => String(id) === currentId);
      if (!allowed) filter.projectId = { $in: [] };
    }
    return;
  }
  filter.projectId = { $in: projectIds };
}

export async function assertStartupMemberProjectAccess(req, projectId) {
  const persona = getStartupPersona(workspaceRoleFromReq(req));
  if (persona !== "member" || !projectId) return;
  const ids = await getMemberAccessibleProjectIds(
    req.user.tenantId,
    req.workspace._id,
    req.user._id,
  );
  if (!ids.some((id) => String(id) === String(projectId))) {
    throw ApiError.forbidden("You do not have access to this project");
  }
}

export async function assertStartupClientProjectAccess(req, projectId) {
  const persona = getStartupPersona(workspaceRoleFromReq(req));
  if (persona !== "client" || !projectId) return;
  const ok = await StartupProject.exists({
    ...scope(req.user.tenantId, req.workspace._id),
    _id: projectId,
    clientUserId: req.user._id,
  });
  if (!ok) throw ApiError.forbidden("You do not have access to this project");
}

export async function assertStartupProjectAccess(req, projectId) {
  if (!projectId) return;
  await assertStartupMemberProjectAccess(req, projectId);
  await assertStartupClientProjectAccess(req, projectId);
}

function syncOid(id) {
  if (!id || !mongoose.isValidObjectId(id)) return null;
  return id;
}

/** Recompute project KPIs from tasks, sprints, roadmap, and bugs. */
export async function syncProjectKpis(tenantId, workspaceId, projectId) {
  const pid = syncOid(projectId);
  if (!pid) return;
  const base = scope(tenantId, workspaceId);

  const [tasks, sprints, roadmap, bugs] = await Promise.all([
    StartupTask.find({ ...base, projectId: pid }).lean(),
    StartupSprint.find({ ...base, projectId: pid }).lean(),
    StartupRoadmap.find({ ...base, projectId: pid }).lean(),
    StartupBug.find({ ...base, projectId: pid }).lean(),
  ]);

  const taskPct = tasks.length
    ? Math.round((tasks.filter((t) => t.status === "done").length / tasks.length) * 100)
    : 0;
  const sprintPct = sprints.length
    ? Math.round((sprints.filter((s) => s.sprintStatus === "completed").length / sprints.length) * 100)
    : 0;
  const roadmapPct = roadmap.length
    ? Math.round(roadmap.reduce((sum, r) => sum + (r.progress || 0), 0) / roadmap.length)
    : 0;
  const bugPct = bugs.length
    ? Math.round(
        (bugs.filter((b) => ["fixed", "closed"].includes(b.status)).length / bugs.length) * 100,
      )
    : 0;

  const metrics = [
    { metricName: "Task completion", metricType: "task_progress", metricValue: taskPct },
    { metricName: "Sprint progress", metricType: "sprint_progress", metricValue: sprintPct },
    { metricName: "Roadmap progress", metricType: "roadmap_progress", metricValue: roadmapPct },
    { metricName: "Bugs resolved", metricType: "bug_resolution", metricValue: bugPct },
  ];

  await Promise.all(
    metrics.map((m) =>
      StartupKPI.findOneAndUpdate(
        { ...base, projectId: pid, metricType: m.metricType },
        {
          $set: {
            metricName: m.metricName,
            metricValue: m.metricValue,
            generatedAt: new Date(),
          },
          $setOnInsert: { tenantId, workspaceId, projectId: pid },
        },
        { upsert: true },
      ),
    ),
  );
}

export function buildOnlineMeetingLink(workspaceId, title) {
  const slug = String(title ?? "meeting")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40);
  const id = String(workspaceId).slice(-8);
  return `https://meet.jit.si/sdw-${id}-${slug}-${Date.now().toString(36)}`;
}
