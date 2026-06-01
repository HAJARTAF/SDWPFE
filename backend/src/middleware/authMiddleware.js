import { verifyAuthToken } from "../services/tokenService.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { ROLE_RANK, ROLES } from "../utils/roles.js";
import { asyncHandler } from "../utils/asyncHandler.js";

/**
 * Extract a JWT from either the Authorization header (Bearer) or an httpOnly cookie.
 */
function extractToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    return header.slice("Bearer ".length).trim();
  }
  if (req.cookies && req.cookies.sdw_token) {
    return req.cookies.sdw_token;
  }
  return null;
}

/**
 * `protect` = verify JWT + load fresh user from DB.
 * Attaches `req.user` (the Mongoose doc) on success.
 *
 * We re-fetch the user every time so role/tenant changes take effect immediately
 * without forcing a re-login — the trade-off is one DB read per request.
 */
export const protect = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized("Authentication required");

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch {
    throw ApiError.unauthorized("Invalid or expired token");
  }

  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized("User no longer exists");

  req.user = user;
  next();
});

/**
 * `requireRole(...allowed)` = RBAC guard.
 *
 *   router.delete("/x", protect, requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN), handler);
 *
 * SuperAdmin is implicitly allowed everywhere (platform-level).
 */
export function requireRole(...allowed) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (req.user.role === ROLES.SUPER_ADMIN) return next();
    if (!allowed.includes(req.user.role)) {
      return next(ApiError.forbidden(`Requires role: ${allowed.join(" or ")}`));
    }
    next();
  };
}

/**
 * `requireMinRole(minRole)` = accept anyone at or above a given rank.
 */
export function requireMinRole(minRole) {
  const min = ROLE_RANK[minRole];
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    const rank = ROLE_RANK[req.user.role] || 0;
    if (rank < min) {
      return next(ApiError.forbidden(`Requires at least ${minRole}`));
    }
    next();
  };
}
