import { User } from "../models/User.js";
import { Tenant } from "../models/Tenant.js";
import { ApiError } from "../utils/ApiError.js";
import { ROLES, SECTORS, normalizeSector, serializeTenant } from "../utils/roles.js";
import { signAuthToken, setAuthCookie, clearAuthCookie } from "../services/tokenService.js";
import { ensurePersonalWorkspace } from "../services/personalWorkspaceService.js";
import { Workspace } from "../models/Workspace.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { Conversation } from "../models/Conversation.js";
import { WORKSPACE_ROLES, DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE } from "../utils/permissions.js";
import { getSectorDashboardVisibility } from "../utils/sectorDashboard.js";

/**
 * Shape returned to the client for auth endpoints.
 * Token is also set as an httpOnly cookie, but we return it in the body
 * so the frontend can use either strategy (localStorage or cookies).
 */
function buildAuthResponse({ user, tenant, token }) {
  return {
    token,
    user: user.toJSON(),
    tenant: serializeTenant(tenant),
  };
}

/**
 * POST /api/auth/register
 *
 * TENANT BOOTSTRAP ONLY.
 * This is the ONE endpoint that creates a brand new tenant + its first Admin
 * in a single call. After this, all subsequent users for that tenant come in
 * via the invitation flow (POST /api/invitations → POST /api/invitations/accept).
 *
 * Public self-signup is intentional here because someone has to be able to
 * create the company in the first place. If you want fully closed sign-ups
 * (e.g. only the SaaS operator can create tenants), gate this behind an
 * env flag or admin-bearer-token check.
 *
 * Steps (atomic-ish via compensating delete on failure):
 *   1. Create the Tenant (companyName + sector)
 *   2. Create the User as Admin of that tenant
 *   3. Set Tenant.ownerId = user._id
 *
 * Body: { name, email, password, companyName, sector }
 */
export async function register(req, res) {
  const { name, email, password, companyName, sector } = req.body || {};

  // --- Validation (kept manual & minimal; can swap for zod later) ---
  const missing = [];
  if (!name) missing.push("name");
  if (!email) missing.push("email");
  if (!password) missing.push("password");
  if (!companyName) missing.push("companyName");
  if (!sector) missing.push("sector");
  if (missing.length) {
    throw ApiError.badRequest("Missing required fields", { missing });
  }

  if (sector === "architecture") {
    throw ApiError.badRequest("The Architecture sector is no longer available. Choose Custom Workspace instead.");
  }
  if (!SECTORS.includes(sector)) {
    throw ApiError.badRequest(`Invalid sector. Must be one of: ${SECTORS.join(", ")}`);
  }
  if (password.length < 8) {
    throw ApiError.badRequest("Password must be at least 8 characters");
  }

  const normalizedEmail = String(email).toLowerCase().trim();

  // Fail FAST on duplicate email — gives a clean 409 instead of a 500 from the
  // unique-index violation, and avoids creating an orphan tenant we'd have to clean up.
  const existing = await User.findOne({ email: normalizedEmail }).select("_id");
  if (existing) {
    throw ApiError.conflict("A user with that email already exists");
  }

  // We avoid Mongo transactions because they require a replica set, which is
  // unusual for local dev. Instead we use a "compensating delete":
  // if creating the user fails, we remove the dangling tenant.
  const tenant = await Tenant.create({ companyName, sector });
  let user;
  try {
    user = await User.create({
      name,
      email: normalizedEmail,
      password,
      role: ROLES.ADMIN,
      tenantId: tenant._id,
    });
    tenant.ownerId = user._id;
    await tenant.save();

    // Company hub workspace + personal space for the founding admin.
    const hub = await Workspace.create({
      tenantId: tenant._id,
      name: companyName,
      description: `Main organisation workspace — ${companyName}`,
      type: "department",
      createdBy: user._id,
    });
    await UserWorkspaceAccess.create({
      tenantId: tenant._id,
      userId: user._id,
      workspaceId: hub._id,
      workspaceRole: WORKSPACE_ROLES.OWNER,
      permissions: DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[WORKSPACE_ROLES.OWNER],
      dashboardVisibility: getSectorDashboardVisibility(normalizeSector(sector), WORKSPACE_ROLES.OWNER),
      invitedBy: user._id,
    });
    await Conversation.create({
      tenantId: tenant._id,
      workspaceId: hub._id,
      type: "workspace",
      channelKind: "general",
      name: hub.name,
      participants: [user._id],
      createdBy: user._id,
    });
    await ensurePersonalWorkspace(user, tenant);
  } catch (err) {
    // Roll back the tenant so we don't leave an orphan
    await Tenant.deleteOne({ _id: tenant._id }).catch(() => {});
    throw err;
  }

  const token = signAuthToken(user);
  setAuthCookie(res, token);

  return res.status(201).json(buildAuthResponse({ user, tenant, token }));
}

/**
 * POST /api/auth/login
 *
 * Body: { email, password }
 *
 * Note: in a multi-tenant system the same email CAN exist in multiple tenants.
 * For now we assume one account per email globally (most SaaS works this way).
 * If we need multi-tenant disambiguation later we'll add a companyId/slug param.
 */
export async function login(req, res) {
  const { email, password } = req.body || {};
  if (!email || !password) {
    throw ApiError.badRequest("email and password are required");
  }

  const normalizedEmail = String(email).toLowerCase().trim();

  // We need the password field which is select:false by default.
  const user = await User.findOne({ email: normalizedEmail }).select("+password");
  if (!user) throw ApiError.unauthorized("Invalid email or password");

  const ok = await user.comparePassword(password);
  if (!ok) throw ApiError.unauthorized("Invalid email or password");

  const tenant = user.tenantId ? await Tenant.findById(user.tenantId) : null;

  const token = signAuthToken(user);
  setAuthCookie(res, token);

  return res.json(buildAuthResponse({ user, tenant, token }));
}

/**
 * GET /api/auth/me
 *
 * Returns the currently authenticated user + their tenant.
 * Frontend calls this on app boot to hydrate auth state from a stored token/cookie.
 */
export async function me(req, res) {
  const tenant = req.user.tenantId ? await Tenant.findById(req.user.tenantId) : null;
  return res.json({
    user: req.user.toJSON(),
    tenant: serializeTenant(tenant),
  });
}

/**
 * POST /api/auth/logout
 *
 * Stateless JWT means we can't truly "revoke" the token without a blocklist,
 * but we can clear the cookie so browser-based sessions are gone.
 */
export async function logout(_req, res) {
  clearAuthCookie(res);
  return res.json({ ok: true });
}
