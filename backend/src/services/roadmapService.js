import mongoose from "mongoose";
import { Roadmap } from "../models/Roadmap.js";
import { User } from "../models/User.js";
import { ProductivityProject } from "../models/ProductivityProject.js";
import { StartupProject } from "../models/StartupProject.js";
import { StartupTask } from "../models/StartupTask.js";
import { ApiError } from "../utils/ApiError.js";
import { PERMISSIONS } from "../utils/permissions.js";
import { emitRoadmapEvent } from "./roadmapBroadcast.js";
import {
  assertStartupProjectAccess,
  getMemberAccessibleProjectIds,
  getStartupPersona,
} from "./startupSyncService.js";

function scopeFilter(tenantId, workspaceId) {
  return {
    tenantId: new mongoose.Types.ObjectId(tenantId),
    workspaceId: new mongoose.Types.ObjectId(workspaceId),
  };
}

function hasPerm(req, perm) {
  if (req.isWorkspaceImplicit) return true;
  const perms = req.effectiveAccess?.permissions ?? req.workspaceAccess?.permissions ?? [];
  return perms.includes(perm);
}

export function assertRoadmapRead(req) {
  if (!hasPerm(req, PERMISSIONS.ROADMAP_READ)) {
    throw ApiError.forbidden("You do not have permission to view the roadmap");
  }
}

export function assertRoadmapManage(req) {
  if (!hasPerm(req, PERMISSIONS.ROADMAP_MANAGE)) {
    throw ApiError.forbidden("Only workspace admins can fully manage roadmaps");
  }
}

export function assertRoadmapWrite(req) {
  if (
    !hasPerm(req, PERMISSIONS.ROADMAP_MANAGE) &&
    !hasPerm(req, PERMISSIONS.ROADMAP_WRITE)
  ) {
    throw ApiError.forbidden("You do not have permission to edit the roadmap structure");
  }
}

export function assertRoadmapContribute(req) {
  if (
    !hasPerm(req, PERMISSIONS.ROADMAP_MANAGE) &&
    !hasPerm(req, PERMISSIONS.ROADMAP_WRITE) &&
    !hasPerm(req, PERMISSIONS.ROADMAP_CONTRIBUTE)
  ) {
    throw ApiError.forbidden("You do not have permission to update roadmap items");
  }
}

function pushActivity(item, action, userId, before, after) {
  item.activityLog.push({
    action,
    userId,
    timestamp: new Date(),
    before: before ?? undefined,
    after: after ?? undefined,
  });
}

function findItemContext(roadmap, itemId) {
  for (const phase of roadmap.phases) {
    const item = phase.items.id(itemId);
    if (item) return { phase, item };
  }
  return null;
}

function normalizeIds(json) {
  const out = { ...json, id: json.id ?? String(json._id) };
  delete out._id;
  if (Array.isArray(out.phases)) {
    out.phases = out.phases.map((phase) => {
      const p = { ...phase, id: phase.id ?? String(phase._id) };
      delete p._id;
      if (Array.isArray(p.items)) {
        p.items = p.items.map((item) => {
          const it = { ...item, id: item.id ?? String(item._id) };
          delete it._id;
          if (Array.isArray(it.comments)) {
            it.comments = it.comments.map((c) => {
              const cm = { ...c, id: c.id ?? String(c._id) };
              delete cm._id;
              return cm;
            });
          }
          return it;
        });
      }
      return p;
    });
  }
  return out;
}

async function enrichRoadmap(doc) {
  if (!doc) return null;
  const json = normalizeIds(doc.toJSON ? doc.toJSON() : doc);
  const userIds = new Set();
  const taskIds = new Set();
  for (const phase of json.phases ?? []) {
    for (const item of phase.items ?? []) {
      if (item.assignedTo) userIds.add(String(item.assignedTo));
      if (item.createdBy) userIds.add(String(item.createdBy));
      if (item.startupTaskId) taskIds.add(String(item.startupTaskId));
      for (const c of item.comments ?? []) {
        if (c.userId) userIds.add(String(c.userId));
      }
    }
  }
  if (json.createdBy) userIds.add(String(json.createdBy));

  const users = userIds.size
    ? await User.find({ _id: { $in: [...userIds] } })
        .select("name email")
        .lean()
    : [];
  const names = Object.fromEntries(users.map((u) => [String(u._id), u.name]));

  const tasks = taskIds.size
    ? await StartupTask.find({ _id: { $in: [...taskIds] } })
        .select("status priority taskType title")
        .lean()
    : [];
  const taskMeta = Object.fromEntries(
    tasks.map((t) => [
      String(t._id),
      {
        startupTaskStatus: t.status,
        startupTaskPriority: t.priority,
        startupTaskType: t.taskType,
        startupTaskTitle: t.title,
      },
    ]),
  );

  return {
    ...json,
    phases: (json.phases ?? []).map((phase) => ({
      ...phase,
      items: (phase.items ?? []).map((item) => ({
        ...item,
        assignedToName: item.assignedTo ? names[String(item.assignedTo)] ?? null : null,
        createdByName: item.createdBy ? names[String(item.createdBy)] ?? null : null,
        ...(item.startupTaskId
          ? taskMeta[String(item.startupTaskId)] ?? { startupTaskStatus: undefined }
          : {}),
        comments: (item.comments ?? []).map((c) => ({
          ...c,
          userName: c.userId ? names[String(c.userId)] ?? "User" : "User",
        })),
      })),
    })),
  };
}

async function loadRoadmap(req, roadmapId) {
  if (!mongoose.isValidObjectId(roadmapId)) throw ApiError.badRequest("Invalid roadmap id");
  const roadmap = await Roadmap.findOne({
    _id: roadmapId,
    ...scopeFilter(req.user.tenantId, req.workspace._id),
  });
  if (!roadmap) throw ApiError.notFound("Roadmap not found");
  if (roadmap.projectId && workspaceSector(req) === "startup") {
    await assertStartupProjectAccess(req, roadmap.projectId);
  }
  return roadmap;
}

async function broadcastRoadmap(workspaceId, event, roadmapDoc) {
  const payload = await enrichRoadmap(roadmapDoc);
  emitRoadmapEvent(String(workspaceId), event, { roadmap: payload });
}

function workspaceSector(req) {
  return req.workspace?.dashboardConfig?.sectorOverride ?? req.tenant?.sector ?? null;
}

function workspaceRoleFromReq(req) {
  return req.effectiveAccess?.workspaceRole ?? req.workspaceAccess?.workspaceRole ?? "member";
}

async function findWorkspaceProject(req, projectId) {
  if (!mongoose.isValidObjectId(projectId)) return null;
  const filter = {
    _id: projectId,
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
  };
  if (workspaceSector(req) === "startup") {
    await assertStartupProjectAccess(req, projectId);
    return StartupProject.findOne({
      ...filter,
      status: { $ne: "archived" },
    });
  }
  return ProductivityProject.findOne({
    ...filter,
    archived: { $ne: true },
  });
}

async function applyStartupRoadmapScope(req, filter, projectId) {
  if (workspaceSector(req) !== "startup") return;
  const persona = getStartupPersona(workspaceRoleFromReq(req));
  if (projectId) {
    await assertStartupProjectAccess(req, projectId);
    return;
  }
  if (persona === "member") {
    const ids = await getMemberAccessibleProjectIds(
      req.user.tenantId,
      req.workspace._id,
      req.user._id,
    );
    filter.$or = [
      { projectId: null },
      { projectId: { $in: ids } },
    ];
  }
  if (persona === "client") {
    const clientProjects = await StartupProject.find({
      tenantId: req.user.tenantId,
      workspaceId: req.workspace._id,
      clientUserId: req.user._id,
    })
      .select("_id")
      .lean();
    filter.$or = [
      { projectId: null },
      { projectId: { $in: clientProjects.map((p) => p._id) } },
    ];
  }
}

export async function listRoadmaps(req, { projectId } = {}) {
  const tenantId = req.user.tenantId;
  const workspaceId = req.workspace._id;
  const filter = { ...scopeFilter(tenantId, workspaceId) };
  if (projectId) {
    if (!mongoose.isValidObjectId(projectId)) throw ApiError.badRequest("Invalid projectId");
    filter.projectId = new mongoose.Types.ObjectId(projectId);
  }
  await applyStartupRoadmapScope(req, filter, projectId);

  if (workspaceSector(req) === "startup" && projectId) {
    const { backfillProjectTasksToRoadmap } = await import("./startupTaskRoadmapSync.js");
    try {
      await backfillProjectTasksToRoadmap({
        tenantId,
        workspaceId,
        projectId,
        actorId: req.user._id,
      });
    } catch (err) {
      console.error("[roadmap] task backfill failed", err);
    }
  }

  const docs = await Roadmap.find(filter).sort({ updatedAt: -1 }).lean();
  const enriched = await Promise.all(docs.map((d) => enrichRoadmap(d)));
  return enriched;
}

export async function createRoadmap(req, { title, description, projectId }) {
  if (!title?.trim()) throw ApiError.badRequest("title is required");

  if (workspaceSector(req) === "startup" && !projectId) {
    throw ApiError.badRequest("Select a project before creating a roadmap");
  }

  if (projectId) {
    if (!mongoose.isValidObjectId(projectId)) throw ApiError.badRequest("Invalid projectId");
    const project = await findWorkspaceProject(req, projectId);
    if (!project) throw ApiError.badRequest("Project not found in this workspace");
  }

  const roadmap = await Roadmap.create({
    tenantId: req.user.tenantId,
    workspaceId: req.workspace._id,
    projectId: projectId || null,
    title: title.trim(),
    description: description?.trim() ?? "",
    createdBy: req.user._id,
    phases: [],
  });

  await broadcastRoadmap(req.workspace._id, "roadmap:created", roadmap);
  return enrichRoadmap(roadmap);
}

export async function updateRoadmap(req, roadmapId, { title, description, projectId }) {
  const roadmap = await loadRoadmap(req, roadmapId);
  if (title !== undefined) roadmap.title = String(title).trim();
  if (description !== undefined) roadmap.description = String(description).trim();
  if (projectId !== undefined) {
    if (projectId === null || projectId === "") {
      roadmap.projectId = null;
    } else {
      if (!mongoose.isValidObjectId(projectId)) throw ApiError.badRequest("Invalid projectId");
      const project = await findWorkspaceProject(req, projectId);
      if (!project) throw ApiError.badRequest("Project not found in this workspace");
      roadmap.projectId = projectId;
    }
  }
  await roadmap.save();
  await broadcastRoadmap(req.workspace._id, "roadmap:updated", roadmap);
  return enrichRoadmap(roadmap);
}

export async function deleteRoadmap(req, roadmapId) {
  const result = await Roadmap.deleteOne({
    _id: roadmapId,
    ...scopeFilter(req.user.tenantId, req.workspace._id),
  });
  if (!result.deletedCount) throw ApiError.notFound("Roadmap not found");
  emitRoadmapEvent(String(req.workspace._id), "roadmap:updated", {
    roadmap: { id: String(roadmapId), deleted: true },
  });
  return { ok: true };
}

export async function addPhase(req, roadmapId, body) {
  const roadmap = await loadRoadmap(req, roadmapId);
  if (!body.name?.trim()) throw ApiError.badRequest("Phase name is required");

  const order =
    body.order ?? (roadmap.phases.length ? Math.max(...roadmap.phases.map((p) => p.order ?? 0)) + 1 : 0);

  roadmap.phases.push({
    name: body.name.trim(),
    order,
    startDate: body.startDate ? new Date(body.startDate) : null,
    endDate: body.endDate ? new Date(body.endDate) : null,
    status: body.status ?? "not_started",
    items: [],
  });
  await roadmap.save();
  await broadcastRoadmap(req.workspace._id, "roadmap:phase:updated", roadmap);
  return enrichRoadmap(roadmap);
}

export async function updatePhase(req, roadmapId, phaseId, body) {
  const roadmap = await loadRoadmap(req, roadmapId);
  const phase = roadmap.phases.id(phaseId);
  if (!phase) throw ApiError.notFound("Phase not found");

  if (body.name !== undefined) phase.name = String(body.name).trim();
  if (body.order !== undefined) phase.order = Number(body.order);
  if (body.startDate !== undefined) phase.startDate = body.startDate ? new Date(body.startDate) : null;
  if (body.endDate !== undefined) phase.endDate = body.endDate ? new Date(body.endDate) : null;
  if (body.status !== undefined) phase.status = body.status;

  await roadmap.save();
  await broadcastRoadmap(req.workspace._id, "roadmap:phase:updated", roadmap);
  return enrichRoadmap(roadmap);
}

export async function deletePhase(req, roadmapId, phaseId) {
  const roadmap = await loadRoadmap(req, roadmapId);
  const phase = roadmap.phases.id(phaseId);
  if (!phase) throw ApiError.notFound("Phase not found");
  phase.deleteOne();
  await roadmap.save();
  await broadcastRoadmap(req.workspace._id, "roadmap:phase:updated", roadmap);
  return enrichRoadmap(roadmap);
}

export async function addItem(req, roadmapId, phaseId, body) {
  const roadmap = await loadRoadmap(req, roadmapId);
  const phase = roadmap.phases.id(phaseId);
  if (!phase) throw ApiError.notFound("Phase not found");
  if (!body.title?.trim()) throw ApiError.badRequest("Item title is required");

  const item = {
    title: body.title.trim(),
    description: body.description?.trim() ?? "",
    type: body.type ?? "task",
    status: body.status ?? "not_started",
    assignedTo: body.assignedTo || null,
    createdBy: req.user._id,
    dueDate: body.dueDate ? new Date(body.dueDate) : null,
    comments: [],
    activityLog: [],
  };
  phase.items.push(item);
  const added = phase.items[phase.items.length - 1];
  pushActivity(added, "created", req.user._id, null, { title: added.title, status: added.status });
  await roadmap.save();
  await broadcastRoadmap(req.workspace._id, "roadmap:item:updated", roadmap);
  return enrichRoadmap(roadmap);
}

export async function updateItem(req, roadmapId, phaseId, itemId, body) {
  const roadmap = await loadRoadmap(req, roadmapId);
  const phase = roadmap.phases.id(phaseId);
  if (!phase) throw ApiError.notFound("Phase not found");
  const item = phase.items.id(itemId);
  if (!item) throw ApiError.notFound("Item not found");

  const canManage =
    hasPerm(req, PERMISSIONS.ROADMAP_MANAGE) || hasPerm(req, PERMISSIONS.ROADMAP_WRITE);
  const isAssignee = item.assignedTo && String(item.assignedTo) === String(req.user._id);

  if (!canManage && !isAssignee) {
    throw ApiError.forbidden("You can only update items assigned to you");
  }

  const before = {
    title: item.title,
    status: item.status,
    assignedTo: item.assignedTo ? String(item.assignedTo) : null,
  };

  if (canManage) {
    if (body.title !== undefined) item.title = String(body.title).trim();
    if (body.description !== undefined) item.description = String(body.description).trim();
    if (body.type !== undefined) item.type = body.type;
    if (body.assignedTo !== undefined) item.assignedTo = body.assignedTo || null;
    if (body.dueDate !== undefined) item.dueDate = body.dueDate ? new Date(body.dueDate) : null;
  }

  if (body.status !== undefined) {
    if (!canManage && !isAssignee) throw ApiError.forbidden("Cannot change status");
    item.status = body.status;
  }

  if (body.description !== undefined && isAssignee && !canManage) {
    item.description = String(body.description).trim();
  }

  const after = {
    title: item.title,
    status: item.status,
    assignedTo: item.assignedTo ? String(item.assignedTo) : null,
  };
  pushActivity(item, "updated", req.user._id, before, after);
  await roadmap.save();
  if (item.startupTaskId && workspaceSector(req) === "startup") {
    const { syncRoadmapItemToStartupTask } = await import("./startupTaskRoadmapSync.js");
    try {
      await syncRoadmapItemToStartupTask(item, req.user.tenantId, req.workspace._id);
    } catch (err) {
      console.error("[roadmap] task reverse sync failed", err);
    }
  }
  await broadcastRoadmap(req.workspace._id, "roadmap:item:updated", roadmap);
  return enrichRoadmap(roadmap);
}

export async function deleteItem(req, roadmapId, phaseId, itemId) {
  const roadmap = await loadRoadmap(req, roadmapId);
  const phase = roadmap.phases.id(phaseId);
  if (!phase) throw ApiError.notFound("Phase not found");
  const item = phase.items.id(itemId);
  if (!item) throw ApiError.notFound("Item not found");
  item.deleteOne();
  await roadmap.save();
  await broadcastRoadmap(req.workspace._id, "roadmap:item:updated", roadmap);
  return enrichRoadmap(roadmap);
}

export async function addComment(req, roadmapId, itemId, message) {
  if (!message?.trim()) throw ApiError.badRequest("message is required");
  const roadmap = await loadRoadmap(req, roadmapId);
  const ctx = findItemContext(roadmap, itemId);
  if (!ctx) throw ApiError.notFound("Item not found");

  const { item } = ctx;
  const canManage =
    hasPerm(req, PERMISSIONS.ROADMAP_MANAGE) || hasPerm(req, PERMISSIONS.ROADMAP_WRITE);
  const isAssignee = item.assignedTo && String(item.assignedTo) === String(req.user._id);
  if (!canManage && !isAssignee && !hasPerm(req, PERMISSIONS.ROADMAP_CONTRIBUTE)) {
    throw ApiError.forbidden("You cannot comment on this item");
  }

  item.comments.push({
    userId: req.user._id,
    message: message.trim(),
  });
  pushActivity(item, "comment", req.user._id, null, { message: message.trim() });
  await roadmap.save();
  await broadcastRoadmap(req.workspace._id, "roadmap:comment:added", roadmap);
  return enrichRoadmap(roadmap);
}

export { enrichRoadmap };
