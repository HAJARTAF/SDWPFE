import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { ApiError } from "./ApiError.js";
import { WORKSPACE_ROLES } from "./permissions.js";

/** Max internal team members (owner/admin/manager/member). Viewers (clients) are excluded. */
export const STARTUP_MAX_TEAM_MEMBERS = 4;

const TEAM_COUNTED_ROLES = [
  WORKSPACE_ROLES.OWNER,
  WORKSPACE_ROLES.ADMIN,
  WORKSPACE_ROLES.MANAGER,
  WORKSPACE_ROLES.MEMBER,
];

const SINGLE_SLOT_TEAM_ROLES = [WORKSPACE_ROLES.MANAGER, WORKSPACE_ROLES.MEMBER];

function activeMembers(members, excludeUserId) {
  if (!excludeUserId) return members;
  return members.filter((m) => String(m.userId) !== String(excludeUserId));
}

export async function assertStartupMemberCapacity(workspaceId, { excludeUserId, newRole } = {}) {
  const members = await UserWorkspaceAccess.find({ workspaceId }).lean();
  const active = activeMembers(members, excludeUserId);

  const isClientInvite = newRole === WORKSPACE_ROLES.VIEWER;

  if (!isClientInvite) {
    const teamCount = active.filter((m) => TEAM_COUNTED_ROLES.includes(m.workspaceRole)).length;
    if (teamCount >= STARTUP_MAX_TEAM_MEMBERS) {
      throw ApiError.conflict(
        `Startup workspaces are limited to ${STARTUP_MAX_TEAM_MEMBERS} team members`,
      );
    }
  }

  if (newRole && SINGLE_SLOT_TEAM_ROLES.includes(newRole)) {
    const occupied = active.filter((m) => m.workspaceRole === newRole);
    if (occupied.length > 0) {
      throw ApiError.conflict(`This workspace already has a member with role "${newRole}"`);
    }
  }
}

export function isStartupSector(tenant) {
  return tenant?.sector === "startup";
}
