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
import { ApiError } from "../utils/ApiError.js";
import {
  scope,
  createStartupNotification,
  notifyWorkspaceRoles,
  recordStartupActivity,
  recomputeSprintMetrics,
  getStartupPersona,
  isInvestorRole,
} from "./startupSyncService.js";
import { ensureStartupWorkspaceSeed } from "./startupWorkspaceSeed.js";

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

function assertNotInvestor(req) {
  if (isInvestorRole(workspaceRole(req))) {
    throw ApiError.forbidden("Investors have read-only access to this resource");
  }
}

function isProductManagerRole(req) {
  return workspaceRole(req) === "manager";
}

function assertProductManager(req) {
  assertNotInvestor(req);
  if (!isProductManagerRole(req)) {
    throw ApiError.forbidden("Only the product manager can manage budgets and funding data");
  }
}

const FINANCE_KPI_TYPES = new Set(["runway", "expense", "investment"]);

function assertFinanceKpiAccess(req, metricType) {
  if (FINANCE_KPI_TYPES.has(metricType)) {
    assertProductManager(req);
  } else {
    assertNotInvestor(req);
  }
}

function isDeveloperPersona(req) {
  return getStartupPersona(workspaceRole(req)) === "developer";
}

async function getDeveloperAssignedProjectIds(req) {
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const rows = await StartupProject.find({
    ...s(tenantId, workspaceId),
    archived: false,
    assignedDevelopers: actorId(req),
  })
    .select("_id")
    .lean();
  return rows.map((r) => r._id);
}

async function assertDeveloperProjectAccess(req, projectId) {
  if (!isDeveloperPersona(req) || !projectId) return;
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const ok = await StartupProject.exists({
    ...s(tenantId, workspaceId),
    _id: oid(projectId),
    assignedDevelopers: actorId(req),
  });
  if (!ok) throw ApiError.forbidden("You are not assigned to this project");
}

function scopeFilterToDeveloperProjects(filter, projectIds) {
  if (!projectIds.length) {
    filter.projectId = { $in: [] };
    return;
  }
  if (filter.projectId) {
    const allowed = projectIds.some((id) => String(id) === String(filter.projectId));
    if (!allowed) filter.projectId = { $in: [] };
    return;
  }
  filter.projectId = { $in: projectIds };
}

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
  const { _id, __v, ...rest } = raw;
  return { ...rest, id, assignedTo: assignedTo ?? undefined, assignee };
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
  await ensureStartupWorkspaceSeed({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    userId: actorId(req),
  });
  const { tenantId, workspaceId } = s(req.user.tenantId, req.workspace._id);
  const role = workspaceRole(req);
  const persona = getStartupPersona(role);

  const projectFilter = { ...s(tenantId, workspaceId), archived: false };
  if (persona === "developer") {
    projectFilter.assignedDevelopers = actorId(req);
  }

  const projects = await StartupProject.find(projectFilter)
    .sort({ updatedAt: -1 })
    .limit(20)
    .populate("assignedProductManager", "name email")
    .lean();
  const developerProjectIds = persona === "developer" ? projects.map((p) => p._id) : null;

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
  ] = await Promise.all([
    StartupSprint.find(sprintFilter).limit(10).lean(),
    isInvestorRole(role) ? [] : StartupBug.find(bugFilter).sort({ severity: -1, createdAt: -1 }).limit(15).lean(),
    StartupDeployment.find(deployFilter).sort({ deploymentDate: -1 }).limit(10).lean(),
    StartupKPI.find({ ...s(tenantId, workspaceId) }).sort({ generatedAt: -1 }).limit(30).lean(),
    StartupNotification.find({ ...s(tenantId, workspaceId), userId: actorId(req), readAt: null })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    StartupActivityLog.find({ ...s(tenantId, workspaceId) }).sort({ createdAt: -1 }).limit(25).lean(),
    UserWorkspaceAccess.find({ workspaceId }).populate("userId", "name email").lean(),
    StartupPresence.find({ ...s(tenantId, workspaceId) }).lean(),
  ]);

  const tasksDueFilter = {
    ...s(tenantId, workspaceId),
    status: { $ne: "done" },
  };
  if (persona === "developer") {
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
    persona === "investor"
      ? []
      : await StartupDailyLog.find({ ...s(tenantId, workspaceId) })
          .sort({ logDate: -1 })
          .limit(persona === "developer" ? 7 : 20)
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
    notifications,
    activity: isInvestorRole(role)
      ? activity.filter((a) => !["bug_reported", "bug_fixed"].includes(a.type))
      : activity,
    members: members.map((m) => ({
      id: m._id,
      workspaceRole: m.workspaceRole,
      user: m.userId,
      presence: presence.find((p) => String(p.userId) === String(m.userId?._id ?? m.userId)),
    })),
    presence,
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
  await ensureStartupWorkspaceSeed({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    userId: actorId(req),
  });
  const filter = { ...s(req.user.tenantId, req.workspace._id), archived: false };
  if (req.query.archived === "true") filter.archived = true;
  if (isDeveloperPersona(req)) {
    filter.assignedDevelopers = actorId(req);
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

  const doc = await StartupProject.create({
    ...s(tenantId, workspaceId),
    title: body.title.trim(),
    description: body.description ?? "",
    category: body.category,
    productType: body.productType,
    status: body.status,
    priority: body.priority,
    roadmapStage: body.roadmapStage,
    completionPercentage: body.completionPercentage ?? 0,
    founderId: body.founderId ?? actorId(req),
    assignedProductManager,
    assignedDevelopers,
    milestones,
    releaseVersion: body.releaseVersion ?? "",
    repositoryLinks: parseLinkList(body.repositoryLinks),
    deploymentLinks: parseLinkList(body.deploymentLinks),
    estimatedBudget: Number(body.estimatedBudget) || 0,
    actualCost: Number(body.actualCost) || 0,
    startDate: parseOptionalDate(body.startDate),
    releaseDate: parseOptionalDate(body.releaseDate),
  });
  await recordStartupActivity({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: doc._id,
    actorId: actorId(req),
    type: "project_created",
    title: `Project created: ${doc.title}`,
  });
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
    "title", "description", "category", "productType", "status", "priority", "roadmapStage",
    "completionPercentage", "assignedProductManager", "assignedDevelopers", "releaseVersion",
    "repositoryLinks", "deploymentLinks", "estimatedBudget", "actualCost", "startDate", "releaseDate", "archived",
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

export async function listSprints(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  if (req.query.projectId) {
    await assertDeveloperProjectAccess(req, req.query.projectId);
    filter.projectId = oid(req.query.projectId);
  } else if (isDeveloperPersona(req)) {
    const ids = await getDeveloperAssignedProjectIds(req);
    scopeFilterToDeveloperProjects(filter, ids);
  }
  return StartupSprint.find(filter).sort({ startDate: -1 }).lean();
}

export async function createSprint(req) {
  assertNotInvestor(req);
  const body = req.body || {};
  const doc = await StartupSprint.create({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: oid(body.projectId),
    sprintName: body.sprintName,
    startDate: body.startDate,
    endDate: body.endDate,
    sprintGoal: body.sprintGoal ?? "",
    sprintStatus: body.sprintStatus ?? "planned",
  });
  await StartupProject.updateOne(
    { _id: doc.projectId },
    { $addToSet: { linkedSprints: doc._id } }
  );
  await recordStartupActivity({
    ...s(req.user.tenantId, req.workspace._id),
    projectId: doc.projectId,
    actorId: actorId(req),
    type: "sprint_created",
    title: `Sprint created: ${doc.sprintName}`,
  });
  await notifyWorkspaceRoles(
    {
      ...s(req.user.tenantId, req.workspace._id),
      type: "sprint_assigned",
      title: "New sprint",
      body: doc.sprintName,
      linkKind: "sprint",
      linkId: doc._id,
    },
    ["manager", "member"]
  );
  return doc;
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
    .populate("assignedTo", "name email");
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
      ["owner", "admin", "manager"]
    );
  }
  await doc.populate("assignedTo", "name email");
  return formatTask(doc);
}

export async function addTaskComment(req) {
  assertNotInvestor(req);
  const doc = await StartupTask.findOne({
    _id: oid(req.params.taskId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Task not found");
  doc.comments.push({ authorId: actorId(req), body: req.body?.body ?? "" });
  await doc.save();
  return doc;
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
  assertNotInvestor(req);
  const doc = await StartupBug.findOne({
    _id: oid(req.params.bugId),
    ...s(req.user.tenantId, req.workspace._id),
  });
  if (!doc) throw ApiError.notFound("Bug not found");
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
  assertNotInvestor(req);
  const body = req.body || {};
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
    ["owner", "admin", "manager", "viewer"]
  );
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
  const allowed = ["milestone", "description", "targetDate", "status", "progress", "approvedByFounder"];
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) doc[key] = req.body[key];
  }
  if (["owner", "admin"].includes(role) && req.body?.approvedByFounder === true) {
    doc.approvedByFounder = true;
  }
  await doc.save();
  return doc;
}

/* ---------- KPIs ---------- */

export async function listKpis(req) {
  const filter = { ...s(req.user.tenantId, req.workspace._id) };
  if (req.query.projectId) filter.projectId = oid(req.query.projectId);
  const rows = await StartupKPI.find(filter).sort({ generatedAt: -1 }).limit(100).lean();
  return rows.map((row) => formatLeanDoc(row));
}

export async function createKpi(req) {
  const body = req.body || {};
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

  const doc = await StartupMeeting.create({
    tenantId,
    workspaceId,
    title: body.title.trim(),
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
    actorId: actorId(req),
    type: "meeting_created",
    title: `Meeting: ${doc.title}`,
  });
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
  return StartupNotification.find({
    ...s(req.user.tenantId, req.workspace._id),
    userId: actorId(req),
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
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

/* ---------- presence ---------- */

export async function listPresence(req) {
  return StartupPresence.find({ ...s(req.user.tenantId, req.workspace._id) }).lean();
}
