import { ApiError } from "../utils/ApiError.js";
import { ROLES } from "../utils/roles.js";

/**
 * extractTenant — must run AFTER `protect`.
 *
 * Pulls `tenantId` off the authenticated user and attaches it to `req.tenantId`.
 * All downstream controllers MUST filter their DB queries by `req.tenantId`
 * (e.g. `Task.find({ tenantId: req.tenantId, ... })`) to enforce isolation.
 *
 * SuperAdmin is special-cased: they can pass `?tenantId=...` (or X-Tenant-Id header)
 * to operate on any tenant. Without an override, they get no implicit tenant.
 */
export function extractTenant(req, _res, next) {
  if (!req.user) return next(ApiError.unauthorized());

  if (req.user.role === ROLES.SUPER_ADMIN) {
    const override = req.query.tenantId || req.headers["x-tenant-id"];
    req.tenantId = override || null;
    return next();
  }

  if (!req.user.tenantId) {
    return next(ApiError.forbidden("User has no tenant assigned"));
  }

  req.tenantId = req.user.tenantId.toString();
  next();
}

/**
 * Guard for routes that MUST operate on a concrete tenant
 * (use after extractTenant for endpoints SuperAdmin shouldn't hit without a target).
 */
export function requireTenant(req, _res, next) {
  if (!req.tenantId) return next(ApiError.badRequest("Tenant context required"));
  next();
}
