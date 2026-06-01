import mongoose from "mongoose";
import { Workspace } from "../models/Workspace.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { Tenant } from "../models/Tenant.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ROLES } from "../utils/roles.js";
import { buildWorkspaceAccessEnvelope } from "../services/accessResolver.js";

/**
 * Resolve `:workspaceId` from the route and attach the Workspace doc + the
 * caller's access row (if any) to `req`. Order of checks:
 *
 *   1. Workspace exists?            (404 if not)
 *   2. Workspace in caller's tenant? (404 — don't leak existence cross-tenant)
 *   3. Caller a tenant Admin?       → unrestricted access (bypasses junction)
 *   4. Otherwise look up UserWorkspaceAccess row
 *
 * `req.workspace`  → the Workspace document
 * `req.workspaceAccess` → the caller's UserWorkspaceAccess (null for tenant Admins)
 */
export const loadWorkspace = asyncHandler(async (req, _res, next) => {
  const { workspaceId } = req.params;
  if (!mongoose.isValidObjectId(workspaceId)) {
    throw ApiError.badRequest("Invalid workspaceId");
  }

  const workspace = await Workspace.findById(workspaceId);
  if (!workspace) throw ApiError.notFound("Workspace not found");

  // Tenant isolation — never reveal that a workspace in another tenant exists.
  if (String(workspace.tenantId) !== String(req.user.tenantId)) {
    throw ApiError.notFound("Workspace not found");
  }

  req.workspace = workspace;

  // Only platform tenant Admins bypass membership — Contributors/Managers
  // must have a UserWorkspaceAccess row for each workspace they open.
  const tenant = await Tenant.findById(req.user.tenantId).select("sector companyName");
  req.tenant = tenant;

  if (
    req.user.role === ROLES.SUPER_ADMIN ||
    req.user.role === ROLES.ADMIN
  ) {
    req.workspaceAccess = null;
    req.isWorkspaceImplicit = true;
    req.effectiveAccess = buildWorkspaceAccessEnvelope({
      user: req.user,
      tenant,
      workspace,
      workspaceAccess: null,
      isImplicit: true,
    });
    return next();
  }

  req.workspaceAccess = await UserWorkspaceAccess.findOne({
    userId: req.user._id,
    workspaceId: workspace._id,
  });

  req.effectiveAccess = buildWorkspaceAccessEnvelope({
    user: req.user,
    tenant,
    workspace,
    workspaceAccess: req.workspaceAccess,
    isImplicit: false,
  });

  next();
});

/**
 * Hard gate: caller must be a member of the workspace (or a tenant admin
 * with implicit access).
 *
 *   router.get("/:workspaceId", protect, loadWorkspace, requireWorkspaceMember, handler);
 */
export function requireWorkspaceMember(req, _res, next) {
  if (req.isWorkspaceImplicit) return next();
  if (!req.workspaceAccess) {
    return next(ApiError.forbidden("Not a member of this workspace"));
  }
  next();
}

/**
 * Hard gate on a specific permission (one of utils/permissions.js constants).
 * Tenant admins bypass.
 *
 *   router.delete("/:workspaceId/docs/:id",
 *     protect, loadWorkspace, requirePermission(PERMISSIONS.DOCS_DELETE), handler);
 */
export function requirePermission(perm) {
  return (req, _res, next) => {
    if (req.isWorkspaceImplicit) return next();
    if (!req.workspaceAccess) {
      return next(ApiError.forbidden("Not a member of this workspace"));
    }
    const perms = req.effectiveAccess?.permissions ?? req.workspaceAccess.permissions;
    if (!perms.includes("*") && !perms.includes(perm)) {
      return next(ApiError.forbidden(`Missing permission: ${perm}`));
    }
    next();
  };
}

/**
 * Hard gate on a specific workspace role.
 *
 *   requireWorkspaceRole("teacher", "admin")
 */
export function requireWorkspaceRole(...allowed) {
  return (req, _res, next) => {
    if (req.isWorkspaceImplicit) return next();
    if (!req.workspaceAccess) {
      return next(ApiError.forbidden("Not a member of this workspace"));
    }
    if (!allowed.includes(req.workspaceAccess.workspaceRole)) {
      return next(ApiError.forbidden(`Requires role: ${allowed.join(" or ")}`));
    }
    next();
  };
}
