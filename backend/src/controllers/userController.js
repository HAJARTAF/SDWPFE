import mongoose from "mongoose";
import { User } from "../models/User.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { isPersonalWorkspace } from "../services/personalWorkspaceService.js";
import { buildWorkspaceAccessEnvelope } from "../services/accessResolver.js";
import { Tenant } from "../models/Tenant.js";
import { Conversation } from "../models/Conversation.js";
import { ApiError } from "../utils/ApiError.js";
import { ROLES, ALL_ROLES, ROLE_RANK } from "../utils/roles.js";
import { PERMISSION_CATALOG } from "../utils/permissionCatalog.js";
import { RESPONSIBILITY_META } from "../utils/responsibilities.js";

function isTenantAdmin(user) {
  return user.role === ROLES.SUPER_ADMIN || user.role === ROLES.ADMIN;
}

/**
 * GET /api/users
 * Optional query: ?role=Admin&q=alice
 *
 * Lists users belonging to the caller's tenant. Authenticated users can
 * see everyone in their tenant (needed for member pickers, mention search,
 * etc.). Sensitive fields (password) are excluded by the model.
 */
export async function listUsers(req, res) {
  const filter = { tenantId: req.user.tenantId };
  if (req.query.role) filter.role = req.query.role;
  if (req.query.q) {
    const q = String(req.query.q).trim();
    filter.$or = [
      { name: { $regex: q, $options: "i" } },
      { email: { $regex: q, $options: "i" } },
    ];
  }
  const users = await User.find(filter).sort({ name: 1 });
  return res.json({ users: users.map((u) => u.toJSON()) });
}

/**
 * GET /api/users/:id
 * Returns a single user (must be in caller's tenant).
 */
export async function getUser(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw ApiError.badRequest("Invalid user id");
  }
  const user = await User.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!user) throw ApiError.notFound("User not found");
  return res.json({ user: user.toJSON() });
}

/**
 * GET /api/users/me/workspaces
 *
 * Convenience endpoint: returns every UserWorkspaceAccess row for the
 * currently authenticated user, with the workspace doc populated. This is
 * what the frontend hits on app boot to build the workspace switcher and
 * the dynamic sidebar.
 */
export async function listMyWorkspaces(req, res) {
  const tenant = await Tenant.findById(req.user.tenantId).select("sector companyName");
  const platformAdmin = isTenantAdmin(req.user);
  const accesses = await UserWorkspaceAccess.find({ userId: req.user._id })
    .populate("workspaceId");
  const workspaces = accesses
    .filter((a) => {
      if (!a.workspaceId || a.workspaceId.archivedAt) return false;
      if (!platformAdmin && isPersonalWorkspace(a.workspaceId)) return false;
      return true;
    })
    .map((a) => ({
      workspace: a.workspaceId.toJSON(),
      access: buildWorkspaceAccessEnvelope({
        user: req.user,
        tenant,
        workspace: a.workspaceId,
        workspaceAccess: a,
        isImplicit: false,
      }),
      membership: {
        workspaceRole: a.workspaceRole,
        permissions: a.permissions,
        dashboardVisibility: a.dashboardVisibility,
        responsibilities: a.responsibilities,
      },
    }));
  return res.json({ workspaces });
}

/**
 * GET /api/users/me/hub
 * User home: assigned workspaces only + lightweight summary (enterprise hub).
 */
export async function getMyHub(req, res) {
  const tenant = await Tenant.findById(req.user.tenantId);
  if (!tenant) throw ApiError.notFound("Tenant not found");

  const platformAdmin = isTenantAdmin(req.user);
  const accesses = await UserWorkspaceAccess.find({ userId: req.user._id })
    .populate("workspaceId");

  const visible = accesses.filter((a) => {
    if (!a.workspaceId || a.workspaceId.archivedAt) return false;
    if (!platformAdmin && isPersonalWorkspace(a.workspaceId)) return false;
    return true;
  });

  const workspaceIds = visible.map((a) => a.workspaceId._id);
  const conversationCount = workspaceIds.length
    ? await Conversation.countDocuments({
        tenantId: req.user.tenantId,
        workspaceId: { $in: workspaceIds },
        participants: req.user._id,
      })
    : 0;

  const workspaces = visible.map((a) => ({
    workspace: a.workspaceId.toJSON(),
    access: buildWorkspaceAccessEnvelope({
      user: req.user,
      tenant,
      workspace: a.workspaceId,
      workspaceAccess: a,
      isImplicit: false,
    }),
  }));

  return res.json({
    tenant: tenant.toJSON(),
    isPlatformAdmin: platformAdmin,
    workspaces,
    summary: {
      workspaceCount: workspaces.length,
      conversationCount,
      upcomingTasks: 0,
      upcomingMeetings: 0,
    },
  });
}

/**
 * GET /api/users/me/catalog
 * Permission + responsibility definitions for admin UI.
 */
export function getMyCatalog(_req, res) {
  return res.json({
    permissions: PERMISSION_CATALOG,
    responsibilities: Object.entries(RESPONSIBILITY_META).map(([key, meta]) => ({
      key,
      ...meta,
    })),
  });
}

/**
 * PATCH /api/users/:id/role
 * Body: { role }
 *
 * Change a user's platform role. Tenant Admin only. You can't promote
 * anyone above your own rank, and you can't demote the last Admin.
 */
export async function updateUserRole(req, res) {
  if (!isTenantAdmin(req.user)) {
    throw ApiError.forbidden("Only tenant Admins can change roles");
  }
  const { role } = req.body || {};
  if (!role || !ALL_ROLES.includes(role)) {
    throw ApiError.badRequest(`role must be one of: ${ALL_ROLES.join(", ")}`);
  }

  if ((ROLE_RANK[role] || 0) > (ROLE_RANK[req.user.role] || 0)) {
    throw ApiError.forbidden("Cannot promote a user above your own rank");
  }

  const target = await User.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!target) throw ApiError.notFound("User not found");

  // Don't let the last tenant Admin demote themselves and orphan the tenant.
  if (target.role === ROLES.ADMIN && role !== ROLES.ADMIN) {
    const remainingAdmins = await User.countDocuments({
      tenantId: req.user.tenantId,
      role: ROLES.ADMIN,
      _id: { $ne: target._id },
    });
    if (remainingAdmins === 0) {
      throw ApiError.badRequest("Cannot demote the last Admin of the tenant");
    }
  }

  target.role = role;
  await target.save();
  return res.json({ user: target.toJSON() });
}

/**
 * DELETE /api/users/:id
 *
 * Remove a user from the tenant. Cleans up their UserWorkspaceAccess rows
 * too — we don't keep zombie membership records.
 */
export async function removeUser(req, res) {
  if (!isTenantAdmin(req.user)) {
    throw ApiError.forbidden("Only tenant Admins can remove users");
  }
  const target = await User.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!target) throw ApiError.notFound("User not found");

  if (String(target._id) === String(req.user._id)) {
    throw ApiError.badRequest("You can't remove yourself");
  }

  if (target.role === ROLES.ADMIN) {
    const remainingAdmins = await User.countDocuments({
      tenantId: req.user.tenantId,
      role: ROLES.ADMIN,
      _id: { $ne: target._id },
    });
    if (remainingAdmins === 0) {
      throw ApiError.badRequest("Cannot remove the last Admin of the tenant");
    }
  }

  await UserWorkspaceAccess.deleteMany({ userId: target._id });
  await target.deleteOne();
  return res.status(204).end();
}
