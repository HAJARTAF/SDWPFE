import mongoose from "mongoose";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";
import { StartupProject } from "../models/StartupProject.js";
import { StartupSprint } from "../models/StartupSprint.js";
import { StartupTask } from "../models/StartupTask.js";
import { StartupBug } from "../models/StartupBug.js";
import { StartupDeployment } from "../models/StartupDeployment.js";
import { StartupRoadmap } from "../models/StartupRoadmap.js";
import { StartupKPI } from "../models/StartupKPI.js";
import { StartupDailyLog } from "../models/StartupDailyLog.js";
import { StartupMeeting } from "../models/StartupMeeting.js";
import { StartupDocument } from "../models/StartupDocument.js";
import { StartupNotification } from "../models/StartupNotification.js";
import { StartupActivityLog } from "../models/StartupActivityLog.js";
import { StartupPresence } from "../models/StartupPresence.js";
import { StartupTeam } from "../models/StartupTeam.js";
import { Conversation } from "../models/Conversation.js";
import { ApiError } from "../utils/ApiError.js";
import {
  scope,
  createStartupNotification,
  notifyUsers,
  notifyWorkspaceRoles,
  recordStartupActivity,
  recomputeSprintMetrics,
  syncProjectKpis,
  buildOnlineMeetingLink,
  getStartupPersona,
  isClientRole,
  isInvestorRole,
  canManageStartupWorkspace,
  getMemberAccessibleProjectIds,
  scopeFilterToProjectIds,
  assertStartupProjectAccess,
} from "./startupSyncService.js";
import { syncStartupTaskToRoadmap } from "./startupTaskRoadmapSync.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STARTUP_UPLOAD_ROOT = path.join(__dirname, "../../uploads/startup");

function ensureStartupUploadDir(workspaceId) {
  const dir = path.join(STARTUP_UPLOAD_ROOT, String(workspaceId));
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function s(tenantId, workspaceId) {
  return scope(tenantId, workspaceId);
}

function actorId(req) {
  return req.user._id;
}

function workspaceRole(req) {
  return req.effectiveAccess?.workspaceRole ?? req.workspaceAccess?.workspaceRole ?? "member";
}

function assertNotClient(req) {
  if (isClientRole(workspaceRole(req))) {
    throw ApiError.forbidden("Clients have read-only access to this resource");
  }
}

/** @deprecated */
const assertNotInvestor = assertNotClient;

function assertTeamLeader(req) {
  assertNotClient(req);
  if (!canManageStartupWorkspace(workspaceRole(req))) {
    throw ApiError.forbidden("Only administration or team leaders can perform this action");
  }
}

function isProductManagerRole(req) {
  return canManageStartupWorkspace(workspaceRole(req));
}

function assertProductManager(req) {
  assertTeamLeader(req);
}

const FINANCE_KPI_TYPES = new Set(["runway", "expense", "investment"]);

function assertFinanceKpiAccess(req, metricType) {
  if (FINANCE_KPI_TYPES.has(metricType)) {
    assertProductManager(req);
  } else {
    assertNotInvestor(req);
  }
}

function isMemberPersona(req) {
  const persona = getStartupPersona(workspaceRole(req));
  return persona === "member";
}

/** @deprecated */
const isDeveloperPersona = isMemberPersona;

async function getMemberProjectIds(req) {
  return getMemberAccessibleProjectIds(req.user.tenantId, req.workspace._id, actorId(req));
}

/** @deprecated */
const getDeveloperAssignedProjectIds = getMemberProjectIds;

async function assertDeveloperProjectAccess(req, projectId) {
  await assertStartupProjectAccess(req, projectId);
}

/** @deprecated */
const scopeFilterToDeveloperProjects = scopeFilterToProjectIds;

function formatProjectRow(row) {
  const doc = formatLeanDoc(row);
  const pm = row.assignedProductManager;
  if (pm && typeof pm === "object") {
    doc.productManager = {
      id: String(pm._id ?? pm.id),
      name: pm.name,
      email: pm.email,
    };
  }
  return doc;
}

function oid(id) {
  if (!id || !mongoose.isValidObjectId(id)) throw ApiError.badRequest("Invalid id");
  return id;
}

/** Developers / tech leads (`member` role) are valid task assignees. */
async function resolveTaskAssignee(tenantId, workspaceId, assignedTo) {
  if (assignedTo === null || assignedTo === "") return null;
  if (assignedTo === undefined) return undefined;
  const userId = oid(assignedTo);
  const access = await UserWorkspaceAccess.findOne({
    tenantId,
    workspaceId,
    userId,
  }).lean();
  if (!access) throw ApiError.badRequest("Assignee must be a member of this workspace");
  if (access.workspaceRole !== "member") {
    throw ApiError.badRequest("Tasks can only be assigned to developers / tech leads");
  }
  return userId;
}

function formatLeanDoc(doc) {
  if (!doc) return doc;
  const raw = doc?.toJSON ? doc.toJSON() : { ...doc };
  const id = raw.id ?? (raw._id != null ? String(raw._id) : undefined);
  const { _id, __v, ...rest } = raw;
  if (Array.isArray(rest.milestones)) {
    rest.milestones = rest.milestones.map((m) => ({
      ...m,
      id: m.id ?? (m._id != null ? String(m._id) : undefined),
    }));
  }
  if (Array.isArray(rest.assignedDevelopers)) {
    rest.assignedDevelopers = rest.assignedDevelopers.map((uid) => String(uid));
  }
  if (rest.assignedProductManager) {
    rest.assignedProductManager = String(rest.assignedProductManager);
  }
  return id != null ? { ...rest, id } : { ...rest };
}

function formatTaskComment(comment) {
  const raw = comment?.toJSON ? comment.toJSON() : { ...comment };
  const authorRaw = raw.authorId;
  let author = null;
  let authorId = raw.authorId;
  if (authorRaw && typeof authorRaw === "object") {
    author = {
      id: String(authorRaw._id ?? authorRaw.id),
      name: authorRaw.name,
      email: authorRaw.email,
    };
    authorId = author.id;
  } else if (authorId) {
    authorId = String(authorId);
  }
  return {
    id: raw.id ?? (raw._id != null ? String(raw._id) : undefined),
    body: raw.body ?? "",
    createdAt: raw.createdAt,
    authorId,
    author,
  };
}

function formatTask(doc) {
  const raw = doc?.toJSON ? doc.toJSON() : { ...doc };
  const id = raw.id ?? (raw._id ? String(raw._id) : undefined);
  let assignedTo = raw.assignedTo;
  let assignee = raw.assignee ?? null;
  if (assignedTo && typeof assignedTo === "object") {
    assignee = {
      id: String(assignedTo._id ?? assignedTo.id),
      name: assignedTo.name,
      email: assignedTo.email,
    };
    assignedTo = assignee.id;
  } else if (assignedTo) {
    assignedTo = String(assignedTo);
  }
  const comments = Array.isArray(raw.comments)
    ? raw.comments.map((c) => formatTaskComment(c))
    : [];
  const { _id, __v, comments: _comments, ...rest } = raw;
  return { ...rest, id, assignedTo: assignedTo ?? undefined, assignee, comments };
}

async function notifyTaskAssigned(tenantId, workspaceId, userId, task) {
  if (!userId) return;
  await createStartupNotification({
    ...s(tenantId, workspaceId),
    userId,
    type: "task_assigned",
    title: "Task assigned",
    body: task.title,
    linkKind: "task",
    linkId: task._id ?? task.id,
  });
}

/* ---------- hub ---------- */

export async function getStartupHub(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const role = workspaceRole(req);
  const persona = getStartupPersona(role);

  const projectFilter = { ...s(tenantId, workspaceId), archived: false };
  let memberProjectIds = null;
  if (persona === "member") {
    memberProjectIds = await getMemberProjectIds(req);
    projectFilter._id = { $in: memberProjectIds };
  }
  if (persona === "client") {
    projectFilter.clientUserId = actorId(req);
  }

  const projects = await StartupProject.find(projectFilter)
    .sort({ updatedAt: -1 })
    .limit(20)
    .populate("assignedProductManager", "name email")
    .lean();
  const developerProjectIds = persona === "member" ? memberProjectIds : null;

  const sprintFilter = { ...s(tenantId, workspaceId), sprintStatus: "active" };
  const bugFilter = {
    ...s(tenantId, workspaceId),
    status: { $in: ["open", "triaged", "in_progress"] },
  };
  const deployFilter = { ...s(tenantId, workspaceId) };
  if (developerProjectIds) {
    scopeFilterToDeveloperProjects(sprintFilter, developerProjectIds);
    scopeFilterToDeveloperProjects(bugFilter, developerProjectIds);
    scopeFilterToDeveloperProjects(deployFilter, developerProjectIds);
  }

  const [
    activeSprints,
    openBugs,
    recentDeployments,
    kpis,
    notifications,
    activity,
    members,
    presence,
    teams,
  ] = await Promise.all([
    StartupSprint.find(sprintFilter).limit(10).lean(),
    isInvestorRole(role) ? [] : StartupBug.find(bugFilter).sort({ severity: -1, createdAt: -1 }).limit(15).lean(),
    StartupDeployment.find(deployFilter).sort({ deploymentDate: -1 }).limit(10).lean(),
    StartupKPI.find(
      developerProjectIds
        ? { ...s(tenantId, workspaceId), projectId: { $in: developerProjectIds } }
        : { ...s(tenantId, workspaceId) },
    )
      .sort({ generatedAt: -1 })
      .limit(30)
      .lean(),
    StartupNotification.find({ ...s(tenantId, workspaceId), userId: actorId(req), readAt: null })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    StartupActivityLog.find({ ...s(tenantId, workspaceId) }).sort({ createdAt: -1 }).limit(25).lean(),
    UserWorkspaceAccess.find({ workspaceId }).populate("userId", "name email").lean(),
    StartupPresence.find({ ...s(tenantId, workspaceId) }).lean(),
    StartupTeam.find(
      persona === "member"
        ? { ...s(tenantId, workspaceId), memberIds: actorId(req) }
        : { ...s(tenantId, workspaceId) },
    )
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean(),
  ]);

  const tasksDueFilter = {
    ...s(tenantId, workspaceId),
    status: { $ne: "done" },
  };
  if (persona === "member") {
    tasksDueFilter.assignedTo = actorId(req);
    if (developerProjectIds?.length) {
      tasksDueFilter.projectId = { $in: developerProjectIds };
    }
  }
  const tasksDue = isInvestorRole(role)
    ? []
    : await StartupTask.find(tasksDueFilter).sort({ dueDate: 1 }).limit(20).lean();

  const roadmapFilter = { ...s(tenantId, workspaceId) };
  if (developerProjectIds) scopeFilterToDeveloperProjects(roadmapFilter, developerProjectIds);
  const roadmap = await StartupRoadmap.find(roadmapFilter).sort({ targetDate: 1 }).limit(30).lean();

  const dailyLogs =
    persona === "client"
      ? []
      : await StartupDailyLog.find({ ...s(tenantId, workspaceId) })
          .sort({ logDate: -1 })
          .limit(persona === "member" ? 7 : 20)
          .lean();

  const funding = {
    estimatedBudget: projects.reduce((sum, p) => sum + (p.estimatedBudget || 0), 0),
    actualCost: projects.reduce((sum, p) => sum + (p.actualCost || 0), 0),
    runwayKpis: kpis.filter((k) => k.metricType === "runway" || k.metricType === "expense" || k.metricType === "investment"),
  };

  return {
    persona,
    role,
    projects: projects.map((row) => formatProjectRow(row)),
    activeSprints,
    openBugs,
    recentDeployments,
    kpis,
    notifications: notifications.map((n) => formatLeanDoc(n)),
    activity: isInvestorRole(role)
      ? activity.filter((a) => !["bug_reported", "bug_fixed"].includes(a.type))
      : activity,
    members: members.map((m) => {
      const u = m.userId;
      const userId = u?._id ?? u;
      return {
        id: m._id,
        workspaceRole: m.workspaceRole,
        user: u
          ? {
              id: String(userId),
              name: u.name ?? "",
              email: u.email ?? "",
            }
          : null,
        presence: presence.find((p) => String(p.userId) === String(userId)),
      };
    }),
    presence,
    teams: await Promise.all(teams.map((t) => formatTeamRow(t))),
    tasksDue,
    roadmap,
    dailyLogs,
    funding,
    stats: {
      projectCount: projects.length,
      activeSprintCount: activeSprints.length,
      openBugCount: openBugs.length,
      criticalBugs: openBugs.filter((b) => b.severity === "critical").length,
    },
  };
}

/* ---------- projects ---------- */

export async function listProjects(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id), archived: false };
  if (req.query.archived === "true") filter.archived = true;
  const persona = getStartupPersona(workspaceRole(req));
  if (persona === "member") {
    const ids = await getMemberProjectIds(req);
    filter._id = { $in: ids };
  }
  if (persona === "client") {
    filter.clientUserId = actorId(req);
  }
  const rows = await StartupProject.find(filter)
    .sort({ updatedAt: -1 })
    .populate("assignedProductManager", "name email")
    .lean();
  return rows.map((row) => formatProjectRow(row));
}

function parseOptionalDate(value) {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function parseLinkList(links) {
  if (!Array.isArray(links)) return [];
  return links
    .map((entry) => {
      if (typeof entry === "string") {
        const url = entry.trim();
        return url ? { label: "Link", url } : null;
      }
      const url = String(entry?.url ?? "").trim();
      if (!url) return null;
      return { label: String(entry?.label ?? "Link").trim() || "Link", url };
    })
    .filter(Boolean);
}

async function resolveWorkspaceMemberIds(tenantId, workspaceId, userIds, { roles } = {}) {
  if (!Array.isArray(userIds) || userIds.length === 0) return [];
  const unique = [...new Set(userIds.map((id) => String(id)))];
  const filter = { tenantId, workspaceId, userId: { $in: unique.map(oid) } };
  if (roles?.length) filter.workspaceRole = { $in: roles };
  const rows = await UserWorkspaceAccess.find(filter).lean();
  if (rows.length !== unique.length) {
    throw ApiError.badRequest("One or more selected team members are not in this workspace");
  }
  return rows.map((r) => r.userId);
}

export async function createProject(req) {
  assertNotInvestor(req);
  const body = { ...(req.body || {}) };
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  if (!body.title?.trim()) throw ApiError.badRequest("Project title is required");
  if (!isProductManagerRole(req)) {
    body.estimatedBudget = 0;
    body.actualCost = 0;
  }

  const assignedDevelopers = await resolveWorkspaceMemberIds(
    tenantId,
    workspaceId,
    body.assignedDevelopers,
    { roles: ["member"] },
  );
  let assignedProductManager;
  if (body.assignedProductManager) {
    const [pmId] = await resolveWorkspaceMemberIds(
      tenantId,
      workspaceId,
      [body.assignedProductManager],
      { roles: ["manager", "admin", "owner"] },
    );
    assignedProductManager = pmId;
  }

  const milestones = Array.isArray(body.milestones)
    ? body.milestones
        .filter((m) => m?.title?.trim())
        .map((m) => ({
          title: m.title.trim(),
          description: m.description ?? "",
          targetDate: parseOptionalDate(m.targetDate),
          status: m.status ?? "planned",
          progress: Number(m.progress) || 0,
        }))
    : body.milestoneTitle?.trim()
      ? [
          {
            title: body.milestoneTitle.trim(),
            description: body.milestoneDescription ?? "",
            targetDate: parseOptionalDate(body.milestoneTargetDate),
            status: "planned",
            progress: 0,
          },
        ]
      : [];

  let teamId;
  if (body.teamId) {
    const team = await StartupTeam.findOne({ _id: oid(body.teamId), ...s(tenantId, workspaceId) });
    if (!team) throw ApiError.badRequest("Team not found");
    teamId = team._id;
  }

  let clientUserId;
  if (body.clientUserId) {
    const [cid] = await resolveWorkspaceMemberIds(tenantId, workspaceId, [body.clientUserId], {
      roles: ["viewer"],
    });
    clientUserId = cid;
  }

  const doc = await StartupProject.create({
    ...s(tenantId, workspaceId),
    title: body.title.trim(),
    description: body.description ?? "",
    category: body.category,
    productType: body.productType,
    projectType: body.projectType ?? "development",
    status: body.status,
    priority: body.priority,
    roadmapStage: body.roadmapStage,
    completionPercentage: body.completionPercentage ?? 0,
    founderId: body.founderId ?? actorId(req),
    assignedProductManager,
    assignedDevelopers,
    teamId,
    clientUserId,
    clientName: body.clientName ?? "",
    tags: Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    deadline: parseOptionalDate(body.deadline),
    milestones,
    releaseVersion: body.releaseVersion ?? "",
    repositoryLinks: parseLinkList(body.repositoryLinks),
    deploymentLinks: parseLinkList(body.deploymentLinks),
    estimatedBudget: Number(body.estimatedBudget) || 0,
    actualCost: Number(body.actualCost) || 0,
    startDate: parseOptionalDate(body.startDate),
    releaseDate: parseOptionalDate(body.releaseDate),
  });

  if (teamId) {
    await StartupTeam.updateOne({ _id: teamId }, { $addToSet: { projectIds: doc._id } });
    const team = await StartupTeam.findById(teamId).lean();
    if (team) {
      await syncStartupProjectConversation({
        tenantId,
        workspaceId,
        projectId: doc._id,
        projectTitle: doc.title,
        teamId: team._id,
        memberIds: team.memberIds ?? [],
        actorUserId: actorId(req),
      });
    }
    if (team?.memberIds?.length) {
      await notifyUsers(
        {
          ...s(tenantId, workspaceId),
          type: "project_created",
          title: "New project assigned to your team",
          body: doc.title,
          linkKind: "project",
          linkId: doc._id,
        },
        team.memberIds.map(String),
      );
    }
  }

  await notifyWorkspaceRoles(
    {
      ...s(tenantId, workspaceId),
      type: "project_created",
      title: "New project",
      body: doc.title,
      linkKind: "project",
      linkId: doc._id,
    },
    ["owner", "admin", "manager", "member"],
  );

  await recordStartupActivity({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: doc._id,
    actorId: actorId(req),
    type: "project_created",
    title: `Project created: ${doc.title}`,
  });
  return formatLeanDoc(doc);
}

export async function deleteProject(req) {
  assertTeamLeader(req);
  const doc = await StartupProject.findOne({
    _id: oid(req.params.projectId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Project not found");
  if (req.query.hard === "true") {
    await doc.deleteOne();
    await StartupTeam.updateMany(
      { ...s(req.user.tenantId, req.workspace._id) },
      { $pull: { projectIds: doc._id } },
    );
    return { deleted: true };
  }
  doc.archived = true;
  doc.status = "archived";
  await doc.save();
  return formatLeanDoc(doc);
}

export async function updateProject(req) {
  assertNotInvestor(req);
  const body = { ...(req.body || {}) };
  const touchesFunding =
    body.estimatedBudget !== undefined || body.actualCost !== undefined;
  if (touchesFunding) {
    assertProductManager(req);
  }
  const doc = await StartupProject.findOne({
    _id: oid(req.params.projectId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Project not found");
  const allowed = [
    "title", "description", "category", "productType", "projectType", "status", "priority", "roadmapStage",
    "completionPercentage", "assignedProductManager", "assignedDevelopers", "teamId", "clientName", "tags",
    "deadline", "releaseVersion", "repositoryLinks", "deploymentLinks", "estimatedBudget", "actualCost",
    "startDate", "releaseDate", "archived",
  ];
  for (const key of allowed) {
    if (body[key] === undefined) continue;
    if (key === "estimatedBudget" || key === "actualCost") {
      doc[key] = Math.max(0, Number(body[key]) || 0);
      continue;
    }
    if (key === "assignedProductManager") {
      if (!body[key]) {
        doc.assignedProductManager = undefined;
        continue;
      }
      const [pmId] = await resolveWorkspaceMemberIds(
        req.user.tenantId,
        req.workspace._id,
        [body[key]],
        { roles: ["manager", "admin", "owner"] },
      );
      doc.assignedProductManager = pmId;
      continue;
    }
    doc[key] = body[key];
  }
  await doc.save();
  await recordStartupActivity({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: doc._id,
    actorId: actorId(req),
    type: "project_updated",
    title: `Project updated: ${doc.title}`,
  });
  const populated = await StartupProject.findById(doc._id)
    .populate("assignedProductManager", "name email")
    .lean();
  return formatProjectRow(populated ?? doc);
}

/* ---------- sprints ---------- */

function fmtSprintDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

async function getProjectMemberUserIds(tenantId, workspaceId, project, excludeUserId) {
  const ids = new Set();
  for (const uid of project?.assignedDevelopers ?? []) {
    if (uid) ids.add(String(uid));
  }
  if (project?.teamId) {
    const team = await StartupTeam.findOne({ _id: project.teamId, ...s(tenantId, workspaceId) })
      .select("memberIds")
      .lean();
    for (const uid of team?.memberIds ?? []) {
      if (uid) ids.add(String(uid));
    }
  }
  if (excludeUserId) ids.delete(String(excludeUserId));
  return [...ids];
}

async function enrichSprints(rows, tenantId, workspaceId) {
  if (!rows?.length) return [];
  const creatorIds = [...new Set(rows.map((r) => r.createdBy).filter(Boolean).map(String))];
  const projectIds = [...new Set(rows.map((r) => r.projectId).filter(Boolean).map(String))];
  const [creators, projects] = await Promise.all([
    creatorIds.length
      ? User.find({ _id: { $in: creatorIds } })
          .select("name email")
          .lean()
      : [],
    projectIds.length
      ? StartupProject.find({ _id: { $in: projectIds } })
          .select("title")
          .lean()
      : [],
  ]);
  const creatorMap = Object.fromEntries(creators.map((u) => [String(u._id), u]));
  const projectMap = Object.fromEntries(projects.map((p) => [String(p._id), p]));
  return rows.map((row) => {
    const base = formatLeanDoc(row);
    const creator = row.createdBy ? creatorMap[String(row.createdBy)] : null;
    const project = projectMap[String(row.projectId)];
    return {
      ...base,
      createdBy: row.createdBy ? String(row.createdBy) : undefined,
      createdByName: creator?.name ?? "",
      projectTitle: project?.title ?? "",
    };
  });
}

function buildSprintNotificationBody({ sprintName, projectTitle, startDate, endDate, sprintGoal, leaderName }) {
  const lines = [
    sprintName,
    projectTitle ? `Project: ${projectTitle}` : "",
    `${fmtSprintDate(startDate)} → ${fmtSprintDate(endDate)}`,
    sprintGoal ? `Goal: ${sprintGoal}` : "",
    leaderName ? `Scheduled by ${leaderName}. Open the sprint board for your tasks.` : "Open the sprint board for details.",
  ];
  return lines.filter(Boolean).join("\n");
}

export async function listSprints(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  if (req.query.projectId) {
    await assertDeveloperProjectAccess(req, req.query.projectId);
    filter.projectId = oid(req.query.projectId);
  } else if (isDeveloperPersona(req)) {
    const ids = await getDeveloperAssignedProjectIds(req);
    scopeFilterToDeveloperProjects(filter, ids);
  }
  const rows = await StartupSprint.find(filter).sort({ startDate: -1 }).lean();
  return enrichSprints(rows, req.user.tenantId, req.workspace._id);
}

export async function createSprint(req) {
  assertTeamLeader(req);
  const body = req.body || {};
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const projectId = oid(body.projectId);
  await assertStartupProjectAccess(req, projectId);
  const project = await StartupProject.findOne({ _id: projectId, ...s(tenantId, workspaceId) }).lean();
  if (!project) throw ApiError.notFound("Project not found");

  const startBase = body.startDate ? new Date(body.startDate) : new Date();
  const endDefault = new Date(startBase);
  endDefault.setDate(endDefault.getDate() + 14);
  const startDate = startBase;
  const endDate = body.endDate ? new Date(body.endDate) : endDefault;
  const creator = actorId(req);
  const leader = await User.findById(creator).select("name email").lean();

  const doc = await StartupSprint.create({
    ...s(tenantId, workspaceId),
    projectId,
    sprintName: body.sprintName,
    startDate,
    endDate,
    sprintGoal: body.sprintGoal ?? "",
    sprintStatus: body.sprintStatus ?? "planned",
    createdBy: creator,
  });
  await StartupProject.updateOne({ _id: doc.projectId }, { $addToSet: { linkedSprints: doc._id } });
  await recordStartupActivity({
    ...s(tenantId, workspaceId),
    projectId: doc.projectId,
    actorId: creator,
    type: "sprint_created",
    title: `Sprint created: ${doc.sprintName}`,
    body: project.title ?? "",
  });

  const memberIds = await getProjectMemberUserIds(tenantId, workspaceId, project, creator);
  const notificationBody = buildSprintNotificationBody({
    sprintName: doc.sprintName,
    projectTitle: project.title,
    startDate: doc.startDate,
    endDate: doc.endDate,
    sprintGoal: doc.sprintGoal,
    leaderName: leader?.name ?? "Team leader",
  });

  if (memberIds.length) {
    await notifyUsers(
      {
        ...s(tenantId, workspaceId),
        type: "sprint_assigned",
        title: "New sprint assigned",
        body: notificationBody,
        linkKind: "sprint",
        linkId: doc._id,
        linkProjectId: String(doc.projectId),
      },
      memberIds,
    );
  } else {
    await notifyWorkspaceRoles(
      {
        ...s(tenantId, workspaceId),
        type: "sprint_assigned",
        title: "New sprint assigned",
        body: notificationBody,
        linkKind: "sprint",
        linkId: doc._id,
        linkProjectId: String(doc.projectId),
      },
      ["member"],
    );
  }

  const [enriched] = await enrichSprints([doc.toObject()], tenantId, workspaceId);
  return enriched ?? formatLeanDoc(doc);
}

export async function updateSprint(req) {
  assertNotInvestor(req);
  const doc = await StartupSprint.findOne({
    _id: oid(req.params.sprintId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Sprint not found");
  const allowed = ["sprintName", "startDate", "endDate", "sprintGoal", "sprintStatus", "tasks"];
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) doc[key] = req.body[key];
  }
  await doc.save();
  await recomputeSprintMetrics(doc._id, req.user.tenantId, req.workspace._id);
  await syncProjectKpis(doc.tenantId, doc.workspaceId, doc.projectId);
  if (doc.sprintStatus === "completed") {
    await notifyWorkspaceRoles(
      {
        ...s(req.user.tenantId, req.workspace._id),
        type: "sprint_completed",
        title: "Sprint completed",
        body: doc.sprintName,
        linkKind: "sprint",
        linkId: doc._id,
      },
      ["owner", "admin", "manager", "member"],
    );
  }
  return doc;
}

/* ---------- tasks ---------- */

export async function listTasks(req) {
  if (isInvestorRole(workspaceRole(req))) throw ApiError.forbidden();
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  if (req.query.projectId) {
    await assertDeveloperProjectAccess(req, req.query.projectId);
    filter.projectId = oid(req.query.projectId);
  } else if (isDeveloperPersona(req)) {
    const ids = await getDeveloperAssignedProjectIds(req);
    scopeFilterToDeveloperProjects(filter, ids);
  }
  if (req.query.sprintId) filter.sprintId = oid(req.query.sprintId);
  if (req.query.assignedTo === "me" || req.query.mine === "true") {
    filter.assignedTo = actorId(req);
  }
  if (req.query.status) filter.status = req.query.status;
  const rows = await StartupTask.find(filter)
    .sort({ updatedAt: -1 })
    .populate("assignedTo", "name email")
    .populate("comments.authorId", "name email");
  return rows.map((row) => formatTask(row));
}

export async function createTask(req) {
  assertNotInvestor(req);
  const body = req.body || {};
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const assignedTo = await resolveTaskAssignee(tenantId, workspaceId, body.assignedTo);
  const doc = await StartupTask.create({
    ...s(tenantId, workspaceId),
    projectId: oid(body.projectId),
    sprintId: body.sprintId ? oid(body.sprintId) : undefined,
    assignedTo: assignedTo ?? undefined,
    createdBy: actorId(req),
    title: body.title,
    description: body.description ?? "",
    taskType: body.taskType,
    priority: body.priority,
    status: body.status ?? "todo",
    estimatedHours: body.estimatedHours ?? 0,
    dueDate: body.dueDate,
  });
  if (doc.sprintId) {
    await StartupSprint.updateOne({ _id: doc.sprintId }, { $addToSet: { tasks: doc._id } });
    await recomputeSprintMetrics(doc.sprintId, tenantId, workspaceId);
  }
  await StartupProject.updateOne({ _id: doc.projectId }, { $addToSet: { linkedTasks: doc._id } });
  if (doc.assignedTo) {
    await notifyTaskAssigned(tenantId, workspaceId, doc.assignedTo, doc);
  }
  try {
    await syncStartupTaskToRoadmap(doc, actorId(req));
  } catch (syncErr) {
    console.error("[startup] task roadmap sync failed", syncErr);
  }
  await doc.populate("assignedTo", "name email");
  return formatTask(doc);
}

export async function updateTask(req) {
  assertNotInvestor(req);
  const doc = await StartupTask.findOne({
    _id: oid(req.params.taskId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Task not found");
  const prevStatus = doc.status;
  const prevAssignee = doc.assignedTo ? String(doc.assignedTo) : null;
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);

  if (isMemberPersona(req)) {
    const uid = String(actorId(req));
    if (!doc.assignedTo || String(doc.assignedTo) !== uid) {
      throw ApiError.forbidden("You can only update tasks assigned to you");
    }
    const memberForbidden = ["assignedTo", "title", "description", "projectId", "sprintId", "priority", "taskType"];
    for (const key of memberForbidden) {
      if (req.body?.[key] !== undefined) {
        throw ApiError.forbidden("Members can only update status, hours, and blockers on assigned tasks");
      }
    }
  }

  if (req.body?.assignedTo !== undefined) {
    const next = await resolveTaskAssignee(tenantId, workspaceId, req.body.assignedTo);
    doc.assignedTo = next ?? undefined;
  }

  const allowed = [
    "title", "description", "taskType", "priority", "status", "estimatedHours", "trackedHours",
    "blockers", "dependencies", "dueDate", "sprintId",
  ];
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) doc[key] = req.body[key];
  }
  await doc.save();
  const nextAssignee = doc.assignedTo ? String(doc.assignedTo) : null;
  if (req.body?.assignedTo !== undefined && nextAssignee && nextAssignee !== prevAssignee) {
    await notifyTaskAssigned(tenantId, workspaceId, doc.assignedTo, doc);
  }
  if (doc.sprintId) {
    await recomputeSprintMetrics(doc.sprintId, req.user.tenantId, req.workspace._id);
  }
  try {
    if (prevStatus !== doc.status && isMemberPersona(req)) {
      await notifyWorkspaceRoles(
        {
          ...s(tenantId, workspaceId),
          type: "task_status_changed",
          title: "Task status updated",
          body: `${doc.title}: ${prevStatus.replace(/_/g, " ")} → ${doc.status.replace(/_/g, " ")}`,
          linkKind: "task",
          linkId: doc._id,
        },
        ["owner", "admin", "manager"],
      );
    }
    if (prevStatus !== "done" && doc.status === "done") {
      await recordStartupActivity({
        ...s(req.user.tenantId, req.workspace._id),
        projectId: doc.projectId,
        actorId: actorId(req),
        type: "task_completed",
        title: `Task completed: ${doc.title}`,
      });
      await notifyWorkspaceRoles(
        {
          ...s(req.user.tenantId, req.workspace._id),
          type: "task_completed",
          title: "Task completed",
          body: doc.title,
          linkKind: "task",
          linkId: doc._id,
        },
        ["owner", "admin", "manager"],
      );
    }
  } catch (notifyErr) {
    console.error("[startup] task update notification failed", notifyErr);
  }
  try {
    await syncStartupTaskToRoadmap(doc, actorId(req));
  } catch (syncErr) {
    console.error("[startup] task roadmap sync failed", syncErr);
  }
  await syncProjectKpis(tenantId, workspaceId, doc.projectId);
  await doc.populate("assignedTo", "name email");
  await doc.populate("comments.authorId", "name email");
  return formatTask(doc);
}

export async function addTaskComment(req) {
  assertNotInvestor(req);
  const doc = await StartupTask.findOne({
    _id: oid(req.params.taskId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Task not found");
  const body = String(req.body?.body ?? "").trim();
  if (!body) throw ApiError.badRequest("Comment cannot be empty");
  await assertDeveloperProjectAccess(req, doc.projectId);
  if (isMemberPersona(req)) {
    const uid = String(actorId(req));
    if (!doc.assignedTo || String(doc.assignedTo) !== uid) {
      throw ApiError.forbidden("You can only comment on tasks assigned to you");
    }
  }
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  doc.comments.push({ authorId: actorId(req), body });
  await doc.save();
  await doc.populate("assignedTo", "name email");
  await doc.populate("comments.authorId", "name email");
  const actor = await User.findById(actorId(req)).select("name").lean();
  try {
    await notifyWorkspaceRoles(
      {
        ...s(tenantId, workspaceId),
        type: "task_comment",
        title: "New task comment",
        body: `${actor?.name ?? "Team member"} on "${doc.title}": ${body.slice(0, 160)}`,
        linkKind: "task",
        linkId: doc._id,
      },
      ["owner", "admin", "manager"],
    );
  } catch (notifyErr) {
    console.error("[startup] task comment notification failed", notifyErr);
  }
  return formatTask(doc);
}

/* ---------- bugs ---------- */

export async function listBugs(req) {
  if (isInvestorRole(workspaceRole(req))) throw ApiError.forbidden();
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  if (req.query.projectId) {
    await assertDeveloperProjectAccess(req, req.query.projectId);
    filter.projectId = oid(req.query.projectId);
  } else if (isDeveloperPersona(req)) {
    const ids = await getDeveloperAssignedProjectIds(req);
    scopeFilterToDeveloperProjects(filter, ids);
  }
  return StartupBug.find(filter).sort({ createdAt: -1 }).lean();
}

export async function createBug(req) {
  assertNotInvestor(req);
  const body = req.body || {};
  await assertDeveloperProjectAccess(req, body.projectId);
  const doc = await StartupBug.create({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: oid(body.projectId),
    reportedBy: actorId(req),
    assignedTo: body.assignedTo,
    title: body.title,
    severity: body.severity,
    environment: body.environment,
    reproductionSteps: body.reproductionSteps ?? "",
    screenshots: body.screenshots ?? [],
  });
  await recordStartupActivity({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: doc.projectId,
    actorId: actorId(req),
    type: "bug_reported",
    title: `Bug reported: ${doc.title}`,
  });
  await notifyWorkspaceRoles(
    {
      ...s(req.user.tenantId, req.workspace._id),
      type: "bug_reported",
      title: "Bug reported",
      body: doc.title,
      linkKind: "bug",
      linkId: doc._id,
    },
    ["owner", "admin", "manager", "member"]
  );
  return doc;
}

export async function updateBug(req) {
  assertNotClient(req);
  const doc = await StartupBug.findOne({
    _id: oid(req.params.bugId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Bug not found");
  const prevAssignee = doc.assignedTo ? String(doc.assignedTo) : null;
  const allowed = ["title", "severity", "environment", "reproductionSteps", "screenshots", "status", "assignedTo"];
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) doc[key] = req.body[key];
  }
  if (req.body?.status === "fixed" || req.body?.status === "closed") {
    doc.fixedAt = new Date();
    await recordStartupActivity({
      ...s(req.user.tenantId, req.workspace._id),
      projectId: doc.projectId,
      actorId: actorId(req),
      type: "bug_fixed",
      title: `Bug fixed: ${doc.title}`,
    });
  }
  await doc.save();
  const nextAssignee = doc.assignedTo ? String(doc.assignedTo) : null;
  if (req.body?.assignedTo !== undefined && nextAssignee && nextAssignee !== prevAssignee) {
    await createStartupNotification({
      ...s(doc.tenantId, doc.workspaceId),
      userId: nextAssignee,
      type: "bug_assigned",
      title: "Bug assigned to you",
      body: doc.title,
      linkKind: "bug",
      linkId: doc._id,
    });
  }
  await syncProjectKpis(doc.tenantId, doc.workspaceId, doc.projectId);
  return doc;
}

/* ---------- deployments ---------- */

export async function listDeployments(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  if (req.query.projectId) {
    await assertDeveloperProjectAccess(req, req.query.projectId);
    filter.projectId = oid(req.query.projectId);
  } else if (isDeveloperPersona(req)) {
    const ids = await getDeveloperAssignedProjectIds(req);
    scopeFilterToDeveloperProjects(filter, ids);
  }
  return StartupDeployment.find(filter).sort({ deploymentDate: -1 }).lean();
}

export async function createDeployment(req) {
  assertNotInvestor(req);
  const body = req.body || {};
  await assertDeveloperProjectAccess(req, body.projectId);
  const doc = await StartupDeployment.create({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: oid(body.projectId),
    environment: body.environment,
    deploymentVersion: body.deploymentVersion,
    deploymentStatus: body.deploymentStatus ?? "pending",
    deployedBy: actorId(req),
    logs: body.logs ?? "",
    rollbackAvailable: body.rollbackAvailable ?? false,
  });
  await recordStartupActivity({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: doc.projectId,
    actorId: actorId(req),
    type: "deployment",
    title: `Deployment ${doc.deploymentStatus}: ${doc.deploymentVersion}`,
  });
  if (doc.deploymentStatus === "failed") {
    await notifyWorkspaceRoles(
      {
        ...s(req.user.tenantId, req.workspace._id),
        type: "deployment_failed",
        title: "Deployment failed",
        body: doc.deploymentVersion,
        linkKind: "deployment",
        linkId: doc._id,
      },
      ["owner", "admin", "manager", "member"]
    );
  }
  return doc;
}

/* ---------- roadmap ---------- */

export async function listRoadmap(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  if (req.query.projectId) {
    await assertDeveloperProjectAccess(req, req.query.projectId);
    filter.projectId = oid(req.query.projectId);
  } else if (isDeveloperPersona(req)) {
    const ids = await getDeveloperAssignedProjectIds(req);
    scopeFilterToDeveloperProjects(filter, ids);
  }
  return StartupRoadmap.find(filter).sort({ targetDate: 1 }).lean();
}

export async function createRoadmapItem(req) {
  assertNotClient(req);
  const body = req.body || {};
  if (!body.projectId) throw ApiError.badRequest("Select a project before creating roadmap items");
  await assertStartupProjectAccess(req, body.projectId);
  const doc = await StartupRoadmap.create({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: oid(body.projectId),
    milestone: body.milestone,
    description: body.description ?? "",
    targetDate: body.targetDate,
    status: body.status ?? "planned",
    progress: body.progress ?? 0,
  });
  await recordStartupActivity({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: doc.projectId,
    actorId: actorId(req),
    type: "roadmap_changed",
    title: `Roadmap item: ${doc.milestone}`,
  });
  await notifyWorkspaceRoles(
    {
      ...s(req.user.tenantId, req.workspace._id),
      type: "roadmap_changed",
      title: "Roadmap updated",
      body: doc.milestone,
      linkKind: "roadmap",
      linkId: doc._id,
    },
    ["owner", "admin", "manager", "member", "viewer"]
  );
  await syncProjectKpis(req.user.tenantId, req.workspace._id, doc.projectId);
  return doc;
}

export async function updateRoadmapItem(req) {
  const role = workspaceRole(req);
  const doc = await StartupRoadmap.findOne({
    _id: oid(req.params.roadmapId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Roadmap item not found");
  if (isInvestorRole(role)) throw ApiError.forbidden();
  await assertStartupProjectAccess(req, doc.projectId);
  const allowed = ["milestone", "description", "targetDate", "status", "progress", "approvedByFounder"];
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) doc[key] = req.body[key];
  }
  if (["owner", "admin"].includes(role) && req.body?.approvedByFounder === true) {
    doc.approvedByFounder = true;
  }
  await doc.save();
  await syncProjectKpis(doc.tenantId, doc.workspaceId, doc.projectId);
  return doc;
}

/* ---------- KPIs ---------- */

export async function listKpis(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  const persona = getStartupPersona(workspaceRole(req));
  if (req.query.projectId) {
    await assertStartupProjectAccess(req, req.query.projectId);
    filter.projectId = oid(req.query.projectId);
  } else if (persona === "member") {
    const ids = await getMemberProjectIds(req);
    scopeFilterToProjectIds(filter, ids);
  } else if (persona === "client") {
    const clientProjects = await StartupProject.find({
      ...s(req.user.tenantId, req.workspace._id),
      clientUserId: actorId(req),
    })
      .select("_id")
      .lean();
    scopeFilterToProjectIds(
      filter,
      clientProjects.map((p) => p._id),
    );
  }
  const rows = await StartupKPI.find(filter).sort({ generatedAt: -1 }).limit(100).lean();
  return rows.map((row) => formatLeanDoc(row));
}

export async function createKpi(req) {
  const body = req.body || {};
  await assertStartupProjectAccess(req, body.projectId);
  const metricType = body.metricType ?? "custom";
  assertFinanceKpiAccess(req, metricType);
  if (!body.metricName?.trim()) throw ApiError.badRequest("Metric name is required");
  const metricValue = Number(body.metricValue);
  if (Number.isNaN(metricValue)) throw ApiError.badRequest("Metric value must be a number");
  const doc = await StartupKPI.create({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: body.projectId ? oid(body.projectId) : undefined,
    metricName: body.metricName.trim(),
    metricValue,
    metricType: body.metricType ?? "custom",
    comparisonData: body.comparisonData ?? {},
    generatedAt: body.generatedAt ? new Date(body.generatedAt) : new Date(),
    recordedBy: actorId(req),
  });
  await recordStartupActivity({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: doc.projectId,
    actorId: actorId(req),
    type: "kpi_recorded",
    title: `KPI: ${doc.metricName}`,
  });
  return formatLeanDoc(doc);
}

export async function updateKpi(req) {
  const doc = await StartupKPI.findOne({
    _id: oid(req.params.kpiId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("KPI not found");
  if (doc.projectId) await assertStartupProjectAccess(req, doc.projectId);
  const nextType = req.body?.metricType ?? doc.metricType ?? "custom";
  assertFinanceKpiAccess(req, nextType);
  const body = req.body || {};
  if (body.metricName !== undefined) {
    if (!String(body.metricName).trim()) throw ApiError.badRequest("Metric name is required");
    doc.metricName = String(body.metricName).trim();
  }
  if (body.metricValue !== undefined) {
    const metricValue = Number(body.metricValue);
    if (Number.isNaN(metricValue)) throw ApiError.badRequest("Metric value must be a number");
    doc.metricValue = metricValue;
  }
  if (body.metricType !== undefined) doc.metricType = body.metricType;
  if (body.comparisonData !== undefined) doc.comparisonData = body.comparisonData;
  if (body.generatedAt !== undefined) {
    const d = new Date(body.generatedAt);
    if (!Number.isNaN(d.getTime())) doc.generatedAt = d;
  }
  if (body.projectId !== undefined) {
    if (body.projectId) await assertStartupProjectAccess(req, body.projectId);
    doc.projectId = body.projectId ? oid(body.projectId) : undefined;
  }
  await doc.save();
  return formatLeanDoc(doc);
}

export async function deleteKpi(req) {
  const doc = await StartupKPI.findOne({
    _id: oid(req.params.kpiId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("KPI not found");
  if (doc.projectId) await assertStartupProjectAccess(req, doc.projectId);
  assertFinanceKpiAccess(req, doc.metricType ?? "custom");
  await doc.deleteOne();
  return { deleted: true };
}

/* ---------- daily logs ---------- */

export async function listDailyLogs(req) {
  if (isInvestorRole(workspaceRole(req))) throw ApiError.forbidden();
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  if (req.query.userId) filter.userId = oid(req.query.userId);
  if (req.query.mine === "true") filter.userId = actorId(req);
  return StartupDailyLog.find(filter).sort({ logDate: -1 }).limit(50).lean();
}

export async function upsertDailyLog(req) {
  if (isInvestorRole(workspaceRole(req))) throw ApiError.forbidden();
  const body = req.body || {};
  const logDate = body.logDate ? new Date(body.logDate) : new Date();
  logDate.setHours(0, 0, 0, 0);
  const doc = await StartupDailyLog.findOneAndUpdate(
    {
      ...s(req.user.tenantId, req.workspace._id),
      userId: actorId(req),
      logDate,
    },
    {
      $set: {
        completedWork: body.completedWork ?? "",
        blockers: body.blockers ?? "",
        nextTasks: body.nextTasks ?? "",
        technicalIssues: body.technicalIssues ?? "",
        workedHours: body.workedHours ?? 0,
      },
      $setOnInsert: {
        tenantId: req.user.tenantId,
        workspaceId: req.workspace._id,
        userId: actorId(req),
        logDate,
      },
    },
    { upsert: true, new: true }
  );
  return doc;
}

/* ---------- meetings ---------- */

async function enrichStartupMeetings(rows) {
  const participantIds = [
    ...new Set(
      rows.flatMap((r) => (r.participants ?? []).map((id) => String(id))),
    ),
  ];
  const creatorIds = [
    ...new Set(rows.map((r) => (r.createdBy ? String(r.createdBy) : null)).filter(Boolean)),
  ];
  const allUserIds = [...new Set([...participantIds, ...creatorIds])];
  const users =
    allUserIds.length > 0
      ? await User.find({ _id: { $in: allUserIds.map((id) => oid(id)) } })
          .select("name email")
          .lean()
      : [];
  const userById = new Map(
    users.map((u) => [
      String(u._id),
      { id: String(u._id), name: u.name ?? "Member", email: u.email ?? "" },
    ]),
  );

  return rows.map((row) => {
    const base = formatLeanDoc(row);
    const participantDetails = (row.participants ?? []).map(
      (id) => userById.get(String(id)) ?? { id: String(id), name: "Member", email: "" },
    );
    const durationMinutes = row.durationMinutes ?? 60;
    let endsAt;
    if (row.scheduledAt) {
      endsAt = new Date(new Date(row.scheduledAt).getTime() + durationMinutes * 60000);
    }
    return {
      ...base,
      participants: participantDetails.map((p) => p.id),
      participantNames: participantDetails.map((p) => p.name),
      participantsDetail: participantDetails,
      createdByName: row.createdBy
        ? userById.get(String(row.createdBy))?.name ?? null
        : null,
      durationMinutes,
      location: row.location ?? "",
      endsAt: endsAt?.toISOString() ?? null,
    };
  });
}

async function assertMeetingParticipants(tenantId, workspaceId, participantIds) {
  const ids = (participantIds ?? []).map((id) => oid(id));
  if (!ids.length) return [];
  const count = await UserWorkspaceAccess.countDocuments({
    tenantId,
    workspaceId,
    userId: { $in: ids },
  });
  if (count !== ids.length) {
    throw ApiError.badRequest("Some selected people are not members of this workspace");
  }
  return ids;
}

export async function listMeetings(req) {
  if (isInvestorRole(workspaceRole(req))) throw ApiError.forbidden();
  const rows = await StartupMeeting.find({ ...s(req.user.tenantId, req.workspace._id) })
    .sort({ scheduledAt: -1 })
    .lean();
  return enrichStartupMeetings(rows);
}

export async function createMeeting(req) {
  assertNotInvestor(req);
  const body = req.body || {};
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  if (!body.title?.trim()) throw ApiError.badRequest("Meeting title is required");
  if (!body.scheduledAt) throw ApiError.badRequest("Date and time are required");

  const scheduledAt = new Date(body.scheduledAt);
  if (Number.isNaN(scheduledAt.getTime())) {
    throw ApiError.badRequest("Invalid date and time");
  }

  const participants = await assertMeetingParticipants(
    tenantId,
    workspaceId,
    body.participants ?? body.participantIds ?? [],
  );

  const meetingType = body.meetingType === "physical" ? "physical" : "online";
  let meetingLink = body.meetingLink ?? "";
  if (meetingType === "online" && !meetingLink?.trim()) {
    meetingLink = buildOnlineMeetingLink(workspaceId, body.title);
  }

  const doc = await StartupMeeting.create({
    tenantId,
    workspaceId,
    projectId: body.projectId ? oid(body.projectId) : undefined,
    teamId: body.teamId ? oid(body.teamId) : undefined,
    title: body.title.trim(),
    meetingType,
    meetingLink,
    scheduledAt,
    durationMinutes: body.durationMinutes ?? 60,
    location: body.location ?? "",
    participants,
    agenda: body.agenda ?? body.description ?? "",
    decisions: body.decisions ?? "",
    actionItems: body.actionItems ?? [],
    createdBy: actorId(req),
  });
  await recordStartupActivity({
    tenantId,
    workspaceId,
    projectId: doc.projectId,
    actorId: actorId(req),
    type: "meeting_created",
    title: `Meeting: ${doc.title}`,
  });
  if (participants.length) {
    await notifyUsers(
      {
        tenantId,
        workspaceId,
        type: "meeting_scheduled",
        title: "Meeting scheduled",
        body: meetingType === "online" ? `${doc.title} — ${meetingLink}` : doc.title,
        linkKind: "meeting",
        linkId: doc._id,
      },
      participants.map(String),
    );
  }
  return (await enrichStartupMeetings([doc.toObject()]))[0];
}

export async function updateMeeting(req) {
  assertNotInvestor(req);
  const doc = await StartupMeeting.findOne({
    _id: oid(req.params.meetingId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Meeting not found");
  const body = req.body ?? {};
  const allowed = [
    "title",
    "scheduledAt",
    "durationMinutes",
    "location",
    "participants",
    "agenda",
    "decisions",
    "actionItems",
    "projectId",
    "teamId",
    "meetingType",
    "meetingLink",
  ];
  for (const key of allowed) {
    if (body[key] !== undefined) doc[key] = body[key];
  }
  if (body.participantIds !== undefined) {
    doc.participants = await assertMeetingParticipants(
      doc.tenantId,
      doc.workspaceId,
      body.participantIds,
    );
  }
  if (body.scheduledAt !== undefined) {
    const scheduledAt = new Date(body.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw ApiError.badRequest("Invalid date and time");
    }
    doc.scheduledAt = scheduledAt;
  }
  await doc.save();
  return (await enrichStartupMeetings([doc.toObject()]))[0];
}

/* ---------- documents ---------- */

export async function listDocuments(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  if (isInvestorRole(workspaceRole(req))) {
    filter.$or = [{ investorVisible: true }, { docType: { $in: ["investor", "pitch"] } }];
  } else if (req.query.docType) {
    filter.docType = req.query.docType;
  }
  if (req.query.projectId) {
    await assertDeveloperProjectAccess(req, req.query.projectId);
    filter.projectId = oid(req.query.projectId);
  } else if (isDeveloperPersona(req)) {
    const ids = await getDeveloperAssignedProjectIds(req);
    scopeFilterToDeveloperProjects(filter, ids);
  }
  const rows = await StartupDocument.find(filter).sort({ updatedAt: -1 }).lean();
  return rows.map((row) => formatLeanDoc(row));
}

export async function createDocument(req) {
  assertNotInvestor(req);
  const body = req.body || {};
  await assertDeveloperProjectAccess(req, body.projectId);
  const doc = await StartupDocument.create({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: body.projectId ? oid(body.projectId) : undefined,
    title: body.title,
    docType: body.docType ?? "product",
    content: body.content ?? "",
    fileUrl: body.fileUrl ?? "",
    investorVisible: body.investorVisible ?? false,
    createdBy: actorId(req),
  });
  await recordStartupActivity({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: doc.projectId,
    actorId: actorId(req),
    type: "document_added",
    title: `Document: ${doc.title}`,
  });
  return formatLeanDoc(doc);
}

export async function uploadDocument(req) {
  assertNotInvestor(req);
  const file = req.file;
  if (!file) throw ApiError.badRequest("file is required");

  const workspaceId = req.workspace._id;
  const destDir = ensureStartupUploadDir(workspaceId);
  const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storedName = `${Date.now()}-${safeName}`;
  const destPath = path.join(destDir, storedName);

  if (file.path) {
    fs.renameSync(file.path, destPath);
  } else {
    throw ApiError.badRequest("Invalid upload");
  }

  const fileUrl = `/uploads/startup/${workspaceId}/${storedName}`;
  const body = req.body || {};
  await assertDeveloperProjectAccess(req, body.projectId);
  const titleFromName = safeName.replace(/\.[^.]+$/, "") || "Uploaded document";
  const title = (body.title || "").trim() || titleFromName;
  const docType = body.docType ?? "product";

  const doc = await StartupDocument.create({
    ...s(req.user.tenantId, workspaceId),
    projectId: body.projectId ? oid(body.projectId) : undefined,
    title,
    docType,
    content: body.content ?? "",
    fileUrl,
    investorVisible: body.investorVisible === "true" || body.investorVisible === true,
    createdBy: actorId(req),
  });

  await recordStartupActivity({
    ...s(req.user.tenantId, workspaceId),
    projectId: doc.projectId,
    actorId: actorId(req),
    type: "document_added",
    title: `Document uploaded: ${doc.title}`,
  });

  return formatLeanDoc(doc);
}

/* ---------- notifications ---------- */

export async function listNotifications(req) {
  const rows = await StartupNotification.find({
    ...s(req.user.tenantId, req.workspace._id),
    userId: actorId(req),
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return rows.map((n) => formatLeanDoc(n));
}

export async function markNotificationsRead(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id), userId: actorId(req), readAt: null };
  if (req.body?.ids?.length) filter._id = { $in: req.body.ids.map(oid) };
  await StartupNotification.updateMany(filter, { $set: { readAt: new Date() } });
  return { ok: true };
}

/* ---------- activity ---------- */

export async function listActivity(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  if (isInvestorRole(workspaceRole(req))) {
    filter.type = { $nin: ["bug_reported", "bug_fixed"] };
  }
  return StartupActivityLog.find(filter).sort({ createdAt: -1 }).limit(50).lean();
}

/* ---------- analytics ---------- */

export async function getAnalytics(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const investor = isInvestorRole(workspaceRole(req));

  const [sprints, tasks, bugs, deployments, kpis, projects] = await Promise.all([
    StartupSprint.find({ ...s(tenantId, workspaceId) }).lean(),
    investor ? [] : StartupTask.find({ ...s(tenantId, workspaceId) }).lean(),
    investor ? [] : StartupBug.find({ ...s(tenantId, workspaceId) }).lean(),
    StartupDeployment.find({ ...s(tenantId, workspaceId) }).lean(),
    StartupKPI.find({ ...s(tenantId, workspaceId) }).sort({ generatedAt: -1 }).limit(100).lean(),
    StartupProject.find({ ...s(tenantId, workspaceId), archived: false }).lean(),
  ]);

  const velocityAvg =
    sprints.length > 0
      ? sprints.reduce((sum, sp) => sum + (sp.velocity || 0), 0) / sprints.length
      : 0;

  const tasksByStatus = tasks.reduce((acc, t) => {
    acc[t.status] = (acc[t.status] || 0) + 1;
    return acc;
  }, {});

  const bugsBySeverity = bugs.reduce((acc, b) => {
    acc[b.severity] = (acc[b.severity] || 0) + 1;
    return acc;
  }, {});

  const deploySuccess = deployments.filter((d) => d.deploymentStatus === "success").length;
  const deployTotal = deployments.length || 1;

  return {
    velocityAvg,
    tasksByStatus,
    bugsBySeverity,
    deploymentSuccessRate: Math.round((deploySuccess / deployTotal) * 100),
    kpiSeries: kpis,
    projectCompletionAvg:
      projects.length > 0
        ? projects.reduce((sum, p) => sum + (p.completionPercentage || 0), 0) / projects.length
        : 0,
    releaseCount: deployments.filter((d) => d.deploymentStatus === "success").length,
  };
}

/* ---------- investor report ---------- */

export async function generateInvestorReport(req) {
  const role = workspaceRole(req);
  if (!["owner", "admin", "manager"].includes(role)) {
    throw ApiError.forbidden("Only founders and product leads can generate investor reports");
  }
  const hub = await getStartupHub(req);
  const content = [
    `# Investor progress report`,
    `Generated: ${new Date().toISOString()}`,
    ``,
    `## Summary`,
    `- Active projects: ${hub.stats.projectCount}`,
    `- Active sprints: ${hub.stats.activeSprintCount}`,
    `- Average project completion: ${hub.funding ? "" : ""}${hub.projects?.length ? Math.round(hub.projects.reduce((s, p) => s + (p.completionPercentage || 0), 0) / hub.projects.length) : 0}%`,
    ``,
    `## Roadmap`,
    ...(hub.roadmap || []).map((r) => `- ${r.milestone} (${r.status}) — ${r.progress}%`),
    ``,
    `## KPIs`,
    ...(hub.kpis || []).slice(0, 15).map((k) => `- ${k.metricName}: ${k.metricValue} (${k.metricType})`),
  ].join("\n");

  const doc = await StartupDocument.create({
    ...s(req.user.tenantId, req.workspace._id),
    title: `Investor report ${new Date().toLocaleDateString()}`,
    docType: "investor",
    content,
    investorVisible: true,
    createdBy: actorId(req),
  });

  await notifyWorkspaceRoles(
    {
      ...s(req.user.tenantId, req.workspace._id),
      type: "investor_report",
      title: "Investor report ready",
      body: doc.title,
      linkKind: "document",
      linkId: doc._id,
    },
    ["viewer"]
  );

  await recordStartupActivity({
    ...s(req.user.tenantId, req.workspace._id),
    actorId: actorId(req),
    type: "report_generated",
    title: "Investor report generated",
  });

  return { document: doc, content };
}

/* ---------- teams ---------- */

async function formatTeamRow(row) {
  const base = formatLeanDoc(row);
  const memberIds = (row.memberIds ?? []).map((id) => String(id));
  const users =
    memberIds.length > 0
      ? await User.find({ _id: { $in: memberIds.map(oid) } })
          .select("name email")
          .lean()
      : [];
  base.members = users.map((u) => ({ id: String(u._id), name: u.name, email: u.email }));
  base.projectIds = (row.projectIds ?? []).map((id) => String(id));
  return base;
}

export async function listTeams(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  const persona = getStartupPersona(workspaceRole(req));
  if (persona === "member") {
    filter.memberIds = actorId(req);
  }
  const rows = await StartupTeam.find(filter).sort({ updatedAt: -1 }).lean();
  return Promise.all(rows.map((r) => formatTeamRow(r)));
}

export async function createTeam(req) {
  assertTeamLeader(req);
  const body = req.body ?? {};
  if (!body.name?.trim()) throw ApiError.badRequest("Team name is required");
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const memberIds = await resolveWorkspaceMemberIds(tenantId, workspaceId, body.memberIds ?? [], {
    roles: ["member", "manager", "admin", "owner"],
  });
  const doc = await StartupTeam.create({
    tenantId,
    workspaceId,
    name: body.name.trim(),
    description: body.description ?? "",
    memberIds,
    projectIds: [],
    createdBy: actorId(req),
  });
  return formatTeamRow(doc.toObject());
}

export async function updateTeam(req) {
  assertTeamLeader(req);
  const doc = await StartupTeam.findOne({
    _id: oid(req.params.teamId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Team not found");
  const body = req.body ?? {};
  if (body.name !== undefined) doc.name = String(body.name).trim();
  if (body.description !== undefined) doc.description = body.description ?? "";
  if (body.memberIds !== undefined) {
    doc.memberIds = await resolveWorkspaceMemberIds(
      doc.tenantId,
      doc.workspaceId,
      body.memberIds,
      { roles: ["member", "manager", "admin", "owner"] },
    );
  }
  await doc.save();
  return formatTeamRow(doc.toObject());
}

export async function deleteTeam(req) {
  assertTeamLeader(req);
  const doc = await StartupTeam.findOne({
    _id: oid(req.params.teamId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Team not found");
  await StartupProject.updateMany(
    { teamId: doc._id },
    { $unset: { teamId: "" } },
  );
  await doc.deleteOne();
  return { deleted: true };
}

async function syncStartupProjectConversation({
  tenantId,
  workspaceId,
  projectId,
  projectTitle,
  teamId,
  memberIds,
  actorUserId,
}) {
  const project = await StartupProject.findById(projectId).select(
    "assignedDevelopers assignedProductManager clientUserId",
  ).lean();

  const participantSet = new Set([...memberIds.map(String), String(actorUserId)]);
  if (project) {
    for (const id of project.assignedDevelopers ?? []) participantSet.add(String(id));
    if (project.assignedProductManager) participantSet.add(String(project.assignedProductManager));
    if (project.clientUserId) participantSet.add(String(project.clientUserId));
  }
  const leaders = await UserWorkspaceAccess.find({
    tenantId,
    workspaceId,
    workspaceRole: { $in: ["owner", "admin", "manager"] },
  })
    .select("userId")
    .lean();
  for (const row of leaders) participantSet.add(String(row.userId));

  const participants = [...participantSet].map((id) => oid(id));
  let existing = await Conversation.findOne({
    tenantId,
    workspaceId,
    linkedStartupProjectId: projectId,
  });

  if (!existing) {
    existing = await Conversation.findOne({
      tenantId,
      workspaceId,
      channelKind: "project",
      linkedStartupProjectId: null,
    });
  }

  if (existing) {
    existing.participants = participants;
    existing.linkedStartupTeamId = teamId;
    existing.linkedStartupProjectId = projectId;
    existing.name = `${projectTitle} — Project`;
    await existing.save();
    return existing;
  }

  return Conversation.create({
    tenantId,
    workspaceId,
    type: "group",
    channelKind: "project",
    name: `${projectTitle} — Project`,
    linkedStartupProjectId: projectId,
    linkedStartupTeamId: teamId,
    participants,
    createdBy: actorUserId,
  });
}

/** Idempotent: open (or create) the project-scoped team chat for messaging. */
export async function ensureProjectConversation(req) {
  assertNotInvestor(req);
  const projectId = oid(req.params.projectId);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  await assertStartupProjectAccess(req, projectId);

  const project = await StartupProject.findOne({
    _id: projectId,
    ...s(tenantId, workspaceId),
    archived: { $ne: true },
  }).lean();
  if (!project) throw ApiError.notFound("Project not found");

  let teamMemberIds = [];
  if (project.teamId) {
    const team = await StartupTeam.findById(project.teamId).select("memberIds").lean();
    teamMemberIds = team?.memberIds ?? [];
  }

  const conv = await syncStartupProjectConversation({
    tenantId,
    workspaceId,
    projectId: project._id,
    projectTitle: project.title,
    teamId: project.teamId,
    memberIds: teamMemberIds,
    actorUserId: actorId(req),
  });

  const uid = String(actorId(req));
  if (!conv.participants.some((id) => String(id) === uid)) {
    conv.participants.push(actorId(req));
    await conv.save();
  }

  return { conversation: conv.toJSON ? conv.toJSON() : formatLeanDoc(conv) };
}

export async function assignProjectToTeam(req) {
  assertTeamLeader(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const scope = s(tenantId, workspaceId);
  const teamId = oid(req.params.teamId);
  const projectId = oid(req.body?.projectId);

  const team = await StartupTeam.findOne({ _id: teamId, ...scope });
  if (!team) throw ApiError.notFound("Team not found");

  const project = await StartupProject.findOne({ _id: projectId, ...scope }).lean();
  if (!project) throw ApiError.notFound("Project not found");

  if (project.teamId && String(project.teamId) !== String(team._id)) {
    await StartupTeam.updateOne(
      { _id: project.teamId, ...scope },
      { $pull: { projectIds: projectId } },
    );
  }

  await StartupProject.updateOne({ _id: projectId, ...scope }, { $set: { teamId: team._id } });
  await StartupTeam.updateOne({ _id: team._id, ...scope }, { $addToSet: { projectIds: projectId } });

  await syncStartupProjectConversation({
    tenantId,
    workspaceId,
    projectId,
    projectTitle: project.title,
    teamId: team._id,
    memberIds: team.memberIds ?? [],
    actorUserId: actorId(req),
  });

  if (team.memberIds?.length) {
    await notifyUsers(
      {
        ...scope,
        type: "project_assigned",
        title: "Project assigned to your team",
        body: project.title,
        linkKind: "project",
        linkId: projectId,
      },
      team.memberIds.map(String),
    );
  }

  const [updatedTeam, updatedProject] = await Promise.all([
    StartupTeam.findById(team._id).lean(),
    StartupProject.findById(projectId).lean(),
  ]);

  return {
    team: await formatTeamRow(updatedTeam),
    project: formatLeanDoc(updatedProject),
  };
}

/* ---------- project reports ---------- */

export async function generateProjectReport(req) {
  assertNotClient(req);
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const projectId = oid(req.params.projectId);
  await assertStartupProjectAccess(req, projectId);
  const project = await StartupProject.findOne({ _id: projectId, ...s(tenantId, workspaceId) }).lean();
  if (!project) throw ApiError.notFound("Project not found");

  const [team, tasks, sprints, roadmap, kpis, bugs, activity] = await Promise.all([
    project.teamId ? StartupTeam.findById(project.teamId).lean() : null,
    StartupTask.find({ ...s(tenantId, workspaceId), projectId }).lean(),
    StartupSprint.find({ ...s(tenantId, workspaceId), projectId }).lean(),
    StartupRoadmap.find({ ...s(tenantId, workspaceId), projectId }).lean(),
    StartupKPI.find({ ...s(tenantId, workspaceId), projectId }).lean(),
    StartupBug.find({ ...s(tenantId, workspaceId), projectId }).lean(),
    StartupActivityLog.find({ ...s(tenantId, workspaceId), projectId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
  ]);

  await syncProjectKpis(tenantId, workspaceId, projectId);
  const freshKpis = await StartupKPI.find({ ...s(tenantId, workspaceId), projectId }).lean();

  const report = {
    generatedAt: new Date().toISOString(),
    project: formatLeanDoc(project),
    team: team ? await formatTeamRow(team) : null,
    tasks: {
      total: tasks.length,
      done: tasks.filter((t) => t.status === "done").length,
      items: tasks.map((t) => formatLeanDoc(t)),
    },
    sprints: {
      total: sprints.length,
      completed: sprints.filter((s) => s.sprintStatus === "completed").length,
      items: sprints.map((s) => formatLeanDoc(s)),
    },
    roadmap: {
      total: roadmap.length,
      avgProgress: roadmap.length
        ? Math.round(roadmap.reduce((sum, r) => sum + (r.progress || 0), 0) / roadmap.length)
        : 0,
      items: roadmap.map((r) => formatLeanDoc(r)),
    },
    kpis: freshKpis.map((k) => formatLeanDoc(k)),
    bugs: {
      total: bugs.length,
      open: bugs.filter((b) => !["fixed", "closed"].includes(b.status)).length,
      items: bugs.map((b) => formatLeanDoc(b)),
    },
    activity: activity.map((a) => formatLeanDoc(a)),
  };

  await notifyWorkspaceRoles(
    {
      ...s(tenantId, workspaceId),
      type: "report_generated",
      title: "Project report generated",
      body: project.title,
      linkKind: "project",
      linkId: projectId,
    },
    ["owner", "admin", "manager"],
  );

  await recordStartupActivity({
    ...s(tenantId, workspaceId),
    projectId,
    actorId: actorId(req),
    type: "report_generated",
    title: `Report generated: ${project.title}`,
  });

  return { report };
}

/* ---------- presence ---------- */

export async function listPresence(req) {
  return StartupPresence.find({ ...s(req.user.tenantId, req.workspace._id) }).lean();
}
