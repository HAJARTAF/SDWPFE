import mongoose from "mongoose";
import { Invitation } from "../models/Invitation.js";
import { User } from "../models/User.js";
import { Workspace } from "../models/Workspace.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { Conversation } from "../models/Conversation.js";
import { Tenant } from "../models/Tenant.js";
import { HrEmployee } from "../models/HrEmployee.js";
import { ApiError } from "../utils/ApiError.js";
import { ROLES, ALL_ROLES } from "../utils/roles.js";
import {
  ALL_WORKSPACE_ROLES,
  WORKSPACE_ROLES,
  DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE,
} from "../utils/permissions.js";
import { getSectorDashboardVisibility } from "../utils/sectorDashboard.js";
import { getDefaultResponsibilities } from "../utils/responsibilities.js";
import { signAuthToken, setAuthCookie } from "../services/tokenService.js";
import { sendInvitationEmail } from "../services/emailService.js";
import { env } from "../config/env.js";

const INVITE_DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/* ---------- helpers ---------- */

function isInviter(user) {
  // Tenant Admins and the platform SuperAdmin can issue invitations.
  // Managers/Contributors cannot (kept conservative; relax later if needed).
  return user.role === ROLES.ADMIN || user.role === ROLES.SUPER_ADMIN;
}

function buildAcceptUrl(token) {
  return `${env.appPublicUrl}/accept-invite/${token}`;
}

/**
 * Send invitation email via Gmail (if configured) or log the link in dev.
 */
async function deliverInvitation(invitation, acceptUrl, { tenantName, inviterName, workspaceNames }) {
  const result = await sendInvitationEmail({
    to: invitation.email,
    recipientName: invitation.name,
    acceptUrl,
    tenantName,
    inviterName,
    workspaceNames,
    expiresAt: invitation.expiresAt,
  });
  if (!result.sent) {
    console.log(`[invitation] accept URL for ${invitation.email}: ${acceptUrl}`);
  }
  return result;
}

/* ---------- create / list / revoke ---------- */

/**
 * POST /api/invitations
 *
 * Body:
 * {
 *   email, name?, role?,
 *   workspaceAccess?: [
 *     { workspaceId, workspaceRole?, permissions?, dashboardVisibility? }
 *   ],
 *   expiresInMs?: number
 * }
 *
 * Tenant Admin only.
 */
export async function createInvitation(req, res) {
  if (!isInviter(req.user)) {
    throw ApiError.forbidden("Only tenant Admins can issue invitations");
  }

  const {
    email, name, role,
    workspaceAccess = [],
    expiresInMs = INVITE_DEFAULT_TTL_MS,
  } = req.body || {};

  if (!email) throw ApiError.badRequest("email is required");
  if (!Array.isArray(workspaceAccess) || workspaceAccess.length === 0) {
    throw ApiError.badRequest(
      "workspaceAccess must include at least one workspace — invited users only see workspaces they are assigned to"
    );
  }
  if (role && !ALL_ROLES.includes(role)) {
    throw ApiError.badRequest(`role must be one of: ${ALL_ROLES.join(", ")}`);
  }
  // Invited users must not become tenant-wide admins (would see every workspace).
  if (role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN) {
    throw ApiError.badRequest(
      "Invitations cannot grant tenant Admin — use Contributor and assign a workspace"
    );
  }

  const normalizedEmail = String(email).toLowerCase().trim();

  // Reject if a user with this email already exists ANYWHERE — emails are
  // globally unique in V1 (see User.js).
  if (await User.findOne({ email: normalizedEmail }).select("_id")) {
    throw ApiError.conflict("A user with this email already exists");
  }

  // Validate every requested workspace belongs to the caller's tenant.
  for (const wa of workspaceAccess) {
    if (!mongoose.isValidObjectId(wa.workspaceId)) {
      throw ApiError.badRequest("Invalid workspaceId in workspaceAccess");
    }
    if (wa.workspaceRole && !ALL_WORKSPACE_ROLES.includes(wa.workspaceRole)) {
      throw ApiError.badRequest(`Invalid workspaceRole: ${wa.workspaceRole}`);
    }
    const ws = await Workspace.findById(wa.workspaceId).select("tenantId");
    if (!ws || String(ws.tenantId) !== String(req.user.tenantId)) {
      throw ApiError.badRequest(`Workspace ${wa.workspaceId} not found in this tenant`);
    }
  }

  const tenantDoc = await Tenant.findById(req.user.tenantId).select("sector").lean();
  const tenantSector = tenantDoc?.sector || "education";
  if (tenantSector === "custom" || tenantSector === "startup") {
    const allowedInviteRoles = [
      WORKSPACE_ROLES.MANAGER,
      WORKSPACE_ROLES.MEMBER,
      WORKSPACE_ROLES.VIEWER,
    ];
    for (const wa of workspaceAccess) {
      if (wa.workspaceRole && !allowedInviteRoles.includes(wa.workspaceRole)) {
        throw ApiError.badRequest(
          `For ${tenantSector} tenants, workspaceRole must be manager, member, or viewer (got: ${wa.workspaceRole})`,
        );
      }
    }
  }

  if (tenantSector === "startup") {
    const { assertStartupMemberCapacity } = await import("../utils/startupWorkspaceLimits.js");
    for (const wa of workspaceAccess) {
      await assertStartupMemberCapacity(wa.workspaceId, {
        newRole: wa.workspaceRole || WORKSPACE_ROLES.MEMBER,
      });
    }
  }

  // If a pending invitation already exists for this email, recycle it
  // (avoids the partial-unique-index 11000 error and gives a fresh token).
  await Invitation.deleteOne({
    tenantId: req.user.tenantId,
    email: normalizedEmail,
    status: "pending",
  });

  const token = Invitation.generateToken();
  const invitation = await Invitation.create({
    tenantId: req.user.tenantId,
    email: normalizedEmail,
    name,
    role: role || ROLES.CONTRIBUTOR,
    workspaceAccess,
    token,
    invitedBy: req.user._id,
    expiresAt: new Date(Date.now() + expiresInMs),
  });

  const acceptUrl = buildAcceptUrl(token);

  const tenant = await Tenant.findById(req.user.tenantId).select("companyName");
  const workspaceDocs = workspaceAccess.length
    ? await Workspace.find({
        _id: { $in: workspaceAccess.map((w) => w.workspaceId) },
      }).select("name")
    : [];

  const emailResult = await deliverInvitation(invitation, acceptUrl, {
    tenantName: tenant?.companyName,
    inviterName: req.user.name || req.user.email,
    workspaceNames: workspaceDocs.map((w) => w.name),
  });

  // Return the token + URL ONLY on creation, so the admin can copy a link
  // if email delivery is offline. Subsequent reads omit `token` (see Invitation.toJSON).
  return res.status(201).json({
    invitation: { ...invitation.toJSON(), token, acceptUrl },
    emailSent: emailResult.sent === true,
    ...(emailResult.error && !emailResult.sent
      ? { emailError: emailResult.error }
      : {}),
  });
}

/**
 * GET /api/invitations
 * Optional query: ?status=pending|accepted|revoked|expired
 *
 * Lists invitations of the current tenant. Tenant Admin only.
 */
export async function listInvitations(req, res) {
  if (!isInviter(req.user)) throw ApiError.forbidden("Tenant Admin only");

  const filter = { tenantId: req.user.tenantId };
  if (req.query.status) filter.status = req.query.status;

  const invitations = await Invitation.find(filter)
    .sort({ createdAt: -1 })
    .populate("invitedBy", "name email");

  return res.json({ invitations: invitations.map((i) => i.toJSON()) });
}

/**
 * DELETE /api/invitations/:id
 * Marks a pending invitation as revoked.
 */
export async function revokeInvitation(req, res) {
  if (!isInviter(req.user)) throw ApiError.forbidden("Tenant Admin only");
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw ApiError.badRequest("Invalid invitation id");
  }
  const invitation = await Invitation.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!invitation) throw ApiError.notFound("Invitation not found");
  if (invitation.status !== "pending") {
    throw ApiError.badRequest(`Cannot revoke a ${invitation.status} invitation`);
  }
  invitation.status = "revoked";
  await invitation.save();
  return res.json({ invitation: invitation.toJSON() });
}

/* ---------- public token endpoints (no auth required) ---------- */

/**
 * GET /api/invitations/by-token/:token
 *
 * Public endpoint. Used by the frontend accept page to render details
 * ("You're being invited to Acme as a Teacher in 1st Year CS") BEFORE the
 * user creates a password. Never returns the token.
 */
export async function getInvitationByToken(req, res) {
  const invitation = await Invitation.findOne({ token: req.params.token })
    .populate("invitedBy", "name email");
  if (!invitation) throw ApiError.notFound("Invitation not found");
  if (!invitation.isUsable()) {
    if (invitation.status === "pending" && invitation.expiresAt <= new Date()) {
      invitation.status = "expired";
      await invitation.save();
    }
    throw ApiError.badRequest(`Invitation is ${invitation.status}`);
  }

  const tenant = await Tenant.findById(invitation.tenantId).select("companyName sector");
  const workspaces = await Workspace.find({
    _id: { $in: invitation.workspaceAccess.map((w) => w.workspaceId) },
  }).select("name type");

  return res.json({
    invitation: {
      ...invitation.toJSON(),
      tenant: tenant ? tenant.toJSON() : null,
      workspaces: workspaces.map((w) => w.toJSON()),
    },
  });
}

/**
 * POST /api/invitations/accept
 *
 * Public endpoint.
 * Body: { token, name?, password }
 *
 * Creates the User, applies all workspace accesses, marks the invitation
 * accepted, and returns an auth token so the user can be logged in immediately.
 */
export async function acceptInvitation(req, res) {
  const { token, name, password } = req.body || {};
  if (!token || !password) throw ApiError.badRequest("token and password are required");
  if (password.length < 8) throw ApiError.badRequest("Password must be at least 8 characters");

  const invitation = await Invitation.findOne({ token });
  if (!invitation) throw ApiError.notFound("Invitation not found");
  if (!invitation.isUsable()) {
    if (invitation.status === "pending" && invitation.expiresAt <= new Date()) {
      invitation.status = "expired";
      await invitation.save();
    }
    throw ApiError.badRequest(`Invitation is ${invitation.status}`);
  }

  // Re-check email collision under the same constraints as createInvitation
  // (race condition: someone could have registered with this email between
  // the invite being issued and now).
  if (await User.findOne({ email: invitation.email }).select("_id")) {
    throw ApiError.conflict("A user with this email already exists");
  }

  const user = await User.create({
    name: name || invitation.name || invitation.email.split("@")[0],
    email: invitation.email,
    password,
    role: invitation.role,
    tenantId: invitation.tenantId,
  });

  const tenant = await Tenant.findById(user.tenantId);
  const sector = tenant?.sector || "education";

  if (sector === "startup") {
    const { assertStartupMemberCapacity } = await import("../utils/startupWorkspaceLimits.js");
    for (const wa of invitation.workspaceAccess) {
      await assertStartupMemberCapacity(wa.workspaceId, {
        newRole: wa.workspaceRole || WORKSPACE_ROLES.MEMBER,
      });
    }
  }

  // Materialise workspace memberships from the invitation only (no extra personal workspace).
  for (const wa of invitation.workspaceAccess) {
    const workspaceRole = wa.workspaceRole || WORKSPACE_ROLES.MEMBER;
    const dashboardVisibility =
      wa.dashboardVisibility?.length
        ? wa.dashboardVisibility
        : getSectorDashboardVisibility(sector, workspaceRole);

    await UserWorkspaceAccess.create({
      tenantId: invitation.tenantId,
      userId: user._id,
      workspaceId: wa.workspaceId,
      workspaceRole,
      permissions:
        wa.permissions ?? DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[workspaceRole] ?? [],
      dashboardVisibility,
      responsibilities:
        wa.responsibilities?.length
          ? wa.responsibilities
          : getDefaultResponsibilities(sector, workspaceRole),
      invitedBy: invitation.invitedBy,
    });
    // Add to the workspace conversation.
    await Conversation.updateOne(
      { workspaceId: wa.workspaceId, type: "workspace" },
      { $addToSet: { participants: user._id } }
    );
  }

  if (invitation.hrProfile && sector === "hr") {
    const profile = invitation.hrProfile;
    for (const wa of invitation.workspaceAccess) {
      const exists = await HrEmployee.exists({
        tenantId: invitation.tenantId,
        workspaceId: wa.workspaceId,
        userId: user._id,
      });
      if (exists) continue;
      await HrEmployee.create({
        tenantId: invitation.tenantId,
        workspaceId: wa.workspaceId,
        userId: user._id,
        fullName: profile.fullName || user.name || invitation.email.split("@")[0],
        email: invitation.email,
        position: profile.position ?? "",
        baseSalary: profile.baseSalary ?? 0,
        monthlyBonus: profile.monthlyBonus ?? 0,
        monthlyDeductions: profile.monthlyDeductions ?? 0,
        currency: profile.currency ?? "USD",
        paymentNotes: profile.paymentNotes ?? "",
        hireDate: new Date(),
        status: "active",
      });
    }
  }

  invitation.status = "accepted";
  invitation.acceptedAt = new Date();
  await invitation.save();

  const authToken = signAuthToken(user);
  setAuthCookie(res, authToken);

  return res.status(201).json({
    token: authToken,
    user: user.toJSON(),
    tenant: tenant ? tenant.toJSON() : null,
  });
}
