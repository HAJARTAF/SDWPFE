import mongoose from "mongoose";
import { Workspace, WORKSPACE_TYPES_ENUM } from "../models/Workspace.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { User } from "../models/User.js";
import { Conversation } from "../models/Conversation.js";
import { ApiError } from "../utils/ApiError.js";
import { ROLES } from "../utils/roles.js";
import {
  WORKSPACE_ROLES,
  ALL_WORKSPACE_ROLES,
  DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE,
} from "../utils/permissions.js";
import { getSectorDashboardVisibility } from "../utils/sectorDashboard.js";
import { getDefaultResponsibilities } from "../utils/responsibilities.js";
import { buildWorkspaceAccessEnvelope } from "../services/accessResolver.js";
import { Tenant } from "../models/Tenant.js";
import { notifyWorkspaceRoleMembers } from "../services/educationSyncService.js";
import { assertStartupMemberCapacity, isStartupSector } from "../utils/startupWorkspaceLimits.js";
import { workspaceSearch } from "../services/hrSearchService.js";

/* ---------- helpers ---------- */

function isTenantAdmin(user) {
  return user.role === ROLES.SUPER_ADMIN || user.role === ROLES.ADMIN;
}

/**
 * Compute the effective permission + visibility arrays for a new access row.
 * - If the caller supplied explicit arrays, use them.
 * - Otherwise pull the defaults for the given workspace role.
 */
async function resolveAccessDefaults({
  workspaceRole,
  permissions,
  dashboardVisibility,
  responsibilities,
  teachingCourses,
  tenantId,
}) {
  const tenant = tenantId ? await Tenant.findById(tenantId).select("sector") : null;
  const sector = tenant?.sector ?? "education";

  let visibility = dashboardVisibility;
  if (!visibility?.length) {
    visibility = getSectorDashboardVisibility(sector, workspaceRole);
  }

  const payload = {
    workspaceRole,
    permissions:
      permissions ?? DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[workspaceRole] ?? [],
    dashboardVisibility: visibility ?? ["overview", "messages"],
    responsibilities:
      responsibilities ?? getDefaultResponsibilities(sector, workspaceRole),
  };
  if (teachingCourses !== undefined) {
    payload.teachingCourses = teachingCourses;
  }
  return payload;
}

/* ---------- workspace CRUD ---------- */

/**
 * POST /api/workspaces
 * Body: { name, description?, type?, parentWorkspaceId?, dashboardConfig?, schedule? }
 *
 * Tenant Admin only. Creates a workspace + its dedicated conversation +
 * grants the creator owner-level access.
 */
export async function createWorkspace(req, res) {
  if (!isTenantAdmin(req.user)) {
    throw ApiError.forbidden("Only tenant Admins can create workspaces");
  }

  const {
    name, description, type, parentWorkspaceId,
    dashboardConfig, schedule,
  } = req.body || {};

  if (!name) throw ApiError.badRequest("name is required");
  if (type && !WORKSPACE_TYPES_ENUM.includes(type)) {
    throw ApiError.badRequest(`type must be one of: ${WORKSPACE_TYPES_ENUM.join(", ")}`);
  }

  // If a parent is specified, ensure it exists in the same tenant.
  if (parentWorkspaceId) {
    if (!mongoose.isValidObjectId(parentWorkspaceId)) {
      throw ApiError.badRequest("Invalid parentWorkspaceId");
    }
    const parent = await Workspace.findById(parentWorkspaceId);
    if (!parent || String(parent.tenantId) !== String(req.user.tenantId)) {
      throw ApiError.badRequest("Parent workspace not found in this tenant");
    }
  }

  const workspace = await Workspace.create({
    tenantId: req.user.tenantId,
    name,
    description,
    type: type || "department",
    parentWorkspaceId: parentWorkspaceId || null,
    dashboardConfig,
    schedule,
    createdBy: req.user._id,
  });

  // Owner access for the creator.
  await UserWorkspaceAccess.create({
    tenantId: req.user.tenantId,
    userId: req.user._id,
    workspaceId: workspace._id,
    ...(await resolveAccessDefaults({
      workspaceRole: WORKSPACE_ROLES.OWNER,
      tenantId: req.user.tenantId,
    })),
    invitedBy: req.user._id,
  });

  // Workspace-wide chat conversation, seeded with the creator as participant.
  await Conversation.create({
    tenantId: req.user.tenantId,
    workspaceId: workspace._id,
    type: "workspace",
    channelKind: "general",
    name: workspace.name,
    participants: [req.user._id],
    createdBy: req.user._id,
  });

  return res.status(201).json({ workspace: workspace.toJSON() });
}

/**
 * GET /api/workspaces
 *
 * Tenant Admins: see every workspace in the tenant.
 * Other users:   see only the workspaces they have access to.
 *
 * Optional query: ?parent=<id|null>&type=<type>
 */
export async function listWorkspaces(req, res) {
  const filter = { tenantId: req.user.tenantId, archivedAt: null };

  if (req.query.type) filter.type = req.query.type;
  if ("parent" in req.query) {
    filter.parentWorkspaceId = req.query.parent === "null" ? null : req.query.parent;
  }

  if (!isTenantAdmin(req.user)) {
    // Restrict to workspaces the user has access to
    const memberships = await UserWorkspaceAccess.find({ userId: req.user._id })
      .select("workspaceId");
    filter._id = { $in: memberships.map((m) => m.workspaceId) };
  }

  const workspaces = await Workspace.find(filter).sort({ createdAt: 1 });
  return res.json({ workspaces: workspaces.map((w) => w.toJSON()) });
}

/**
 * GET /api/workspaces/:workspaceId
 * Returns the workspace + the caller's effective access (role, perms, visibility).
 */
export async function getWorkspace(req, res) {
  const tenant = await Tenant.findById(req.user.tenantId).select("sector companyName");
  const effectiveAccess = buildWorkspaceAccessEnvelope({
    user: req.user,
    tenant,
    workspace: req.workspace,
    workspaceAccess: req.workspaceAccess,
    isImplicit: req.isWorkspaceImplicit,
  });

  return res.json({
    workspace: req.workspace.toJSON(),
    access: effectiveAccess,
    membership: req.isWorkspaceImplicit
      ? null
      : req.workspaceAccess?.toJSON() ?? null,
  });
}

/**
 * PATCH /api/workspaces/:workspaceId
 * Body: { name?, description?, type?, parentWorkspaceId?, dashboardConfig?, schedule? }
 *
 * Tenant Admin or workspace OWNER/ADMIN.
 */
export async function updateWorkspace(req, res) {
  const wsAccess = req.workspaceAccess;
  const allowed =
    req.isWorkspaceImplicit ||
    (wsAccess &&
      [WORKSPACE_ROLES.OWNER, WORKSPACE_ROLES.ADMIN].includes(wsAccess.workspaceRole));
  if (!allowed) throw ApiError.forbidden("Requires workspace admin");

  const scheduleUpdated =
    req.body.schedule !== undefined &&
    JSON.stringify(req.body.schedule) !== JSON.stringify(req.workspace.schedule);

  const updatable = ["name", "description", "type", "parentWorkspaceId",
                     "dashboardConfig", "schedule"];
  for (const field of updatable) {
    if (req.body[field] !== undefined) req.workspace[field] = req.body[field];
  }
  await req.workspace.save();

  if (
    scheduleUpdated &&
    (req.workspace.type === "class" || req.workspace.type === "group")
  ) {
    await notifyWorkspaceRoleMembers({
      tenantId: req.user.tenantId,
      workspaceId: req.workspace._id,
      roles: ["student", "teacher"],
      type: "timetable",
      title: "Timetable updated",
      body: "Administration published changes to your weekly schedule.",
      linkView: "calendar",
    });
  }

  return res.json({ workspace: req.workspace.toJSON() });
}

/**
 * DELETE /api/workspaces/:workspaceId
 * Soft-delete via `archivedAt`. Tenant Admin only.
 */
export async function archiveWorkspace(req, res) {
  if (!isTenantAdmin(req.user)) {
    throw ApiError.forbidden("Only tenant Admins can archive workspaces");
  }
  req.workspace.archivedAt = new Date();
  await req.workspace.save();
  return res.json({ workspace: req.workspace.toJSON() });
}

/* ---------- membership management ---------- */

/**
 * POST /api/workspaces/:workspaceId/members
 * Body: { userId, workspaceRole?, permissions?, dashboardVisibility? }
 *
 * Tenant Admin or workspace OWNER/ADMIN. Adds an EXISTING tenant user to
 * this workspace. New users (outside the tenant) come in via invitations.
 */
export async function addMember(req, res) {
  const wsAccess = req.workspaceAccess;
  const allowed =
    req.isWorkspaceImplicit ||
    (wsAccess &&
      [WORKSPACE_ROLES.OWNER, WORKSPACE_ROLES.ADMIN].includes(wsAccess.workspaceRole));
  if (!allowed) throw ApiError.forbidden("Requires workspace admin");

  const { userId, workspaceRole, permissions, dashboardVisibility, responsibilities, teachingCourses } =
    req.body || {};
  if (!userId) throw ApiError.badRequest("userId is required");
  if (workspaceRole && !ALL_WORKSPACE_ROLES.includes(workspaceRole)) {
    throw ApiError.badRequest(`workspaceRole must be one of: ${ALL_WORKSPACE_ROLES.join(", ")}`);
  }

  const user = await User.findById(userId);
  if (!user || String(user.tenantId) !== String(req.user.tenantId)) {
    throw ApiError.notFound("User not found in this tenant");
  }

  const existing = await UserWorkspaceAccess.findOne({
    userId: user._id,
    workspaceId: req.workspace._id,
  });
  if (existing) throw ApiError.conflict("User already a member of this workspace");

  const role = workspaceRole || WORKSPACE_ROLES.MEMBER;
  if (isStartupSector(req.tenant)) {
    await assertStartupMemberCapacity(req.workspace._id, { newRole: role });
  }
  const access = await UserWorkspaceAccess.create({
    tenantId: req.user.tenantId,
    userId: user._id,
    workspaceId: req.workspace._id,
    ...(await resolveAccessDefaults({
      workspaceRole: role,
      permissions,
      dashboardVisibility,
      responsibilities,
      teachingCourses,
      tenantId: req.user.tenantId,
    })),
    invitedBy: req.user._id,
  });

  // Add to the workspace conversation as a participant.
  await Conversation.updateOne(
    { workspaceId: req.workspace._id, type: "workspace" },
    { $addToSet: { participants: user._id } }
  );

  return res.status(201).json({ access: access.toJSON() });
}

/**
 * GET /api/workspaces/:workspaceId/members
 * Optional query: ?role=teacher
 * Returns hydrated user info alongside each access row.
 */
export async function listMembers(req, res) {
  const filter = { workspaceId: req.workspace._id };
  if (req.query.role) filter.workspaceRole = req.query.role;

  const accesses = await UserWorkspaceAccess.find(filter)
    .populate("userId", "name email role");

  const members = accesses.map((a) => ({
    ...a.toJSON(),
    user: a.userId, // populated
  }));

  return res.json({ members });
}

/**
 * PATCH /api/workspaces/:workspaceId/members/:userId
 * Body: { workspaceRole?, permissions?, dashboardVisibility? }
 */
export async function updateMember(req, res) {
  const wsAccess = req.workspaceAccess;
  const allowed =
    req.isWorkspaceImplicit ||
    (wsAccess &&
      [WORKSPACE_ROLES.OWNER, WORKSPACE_ROLES.ADMIN].includes(wsAccess.workspaceRole));
  if (!allowed) throw ApiError.forbidden("Requires workspace admin");

  const access = await UserWorkspaceAccess.findOne({
    workspaceId: req.workspace._id,
    userId: req.params.userId,
  });
  if (!access) throw ApiError.notFound("Membership not found");

  if (req.body.workspaceRole !== undefined) {
    if (!ALL_WORKSPACE_ROLES.includes(req.body.workspaceRole)) {
      throw ApiError.badRequest("Invalid workspaceRole");
    }
    access.workspaceRole = req.body.workspaceRole;
    if (req.body.dashboardVisibility === undefined) {
      const tenant = await Tenant.findById(req.user.tenantId).select("sector");
      if (tenant?.sector) {
        access.dashboardVisibility = getSectorDashboardVisibility(
          tenant.sector,
          access.workspaceRole
        );
        access.responsibilities = getDefaultResponsibilities(
          tenant.sector,
          access.workspaceRole
        );
      }
    }
  }
  if (req.body.permissions !== undefined) access.permissions = req.body.permissions;
  if (req.body.dashboardVisibility !== undefined) access.dashboardVisibility = req.body.dashboardVisibility;
  if (req.body.responsibilities !== undefined) access.responsibilities = req.body.responsibilities;
  if (req.body.teachingCourses !== undefined) access.teachingCourses = req.body.teachingCourses;

  await access.save();
  return res.json({ access: access.toJSON() });
}

/**
 * DELETE /api/workspaces/:workspaceId/members/:userId
 */
export async function removeMember(req, res) {
  const wsAccess = req.workspaceAccess;
  const allowed =
    req.isWorkspaceImplicit ||
    (wsAccess &&
      [WORKSPACE_ROLES.OWNER, WORKSPACE_ROLES.ADMIN].includes(wsAccess.workspaceRole));
  if (!allowed) throw ApiError.forbidden("Requires workspace admin");

  // Don't let the last OWNER orphan the workspace.
  const target = await UserWorkspaceAccess.findOne({
    workspaceId: req.workspace._id,
    userId: req.params.userId,
  });
  if (!target) return res.status(204).end();

  if (target.workspaceRole === WORKSPACE_ROLES.OWNER) {
    const otherOwners = await UserWorkspaceAccess.countDocuments({
      workspaceId: req.workspace._id,
      workspaceRole: WORKSPACE_ROLES.OWNER,
      userId: { $ne: target.userId },
    });
    if (otherOwners === 0) {
      throw ApiError.badRequest("Cannot remove the last owner of the workspace");
    }
  }

  await target.deleteOne();
  await Conversation.updateOne(
    { workspaceId: req.workspace._id, type: "workspace" },
    { $pull: { participants: target.userId } }
  );
  return res.status(204).end();
}

/** Cross-sector workspace search (HR implemented; others can extend). */
export async function searchWorkspace(req, res) {
  const result = await workspaceSearch(req);
  return res.json(result);
}
