import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { ApiError } from "./ApiError.js";
import { WORKSPACE_ROLES } from "./permissions.js";

export const STARTUP_MAX_MEMBERS = 4;

const STARTUP_SLOT_ROLES = [
  WORKSPACE_ROLES.OWNER,
  WORKSPACE_ROLES.ADMIN,
  WORKSPACE_ROLES.MANAGER,
  WORKSPACE_ROLES.MEMBER,
  WORKSPACE_ROLES.VIEWER,
];

export async function assertStartupMemberCapacity(workspaceId, { excludeUserId, newRole } = {}) {
  const members = await UserWorkspaceAccess.find({ workspaceId }).lean();
  if (members.length >= STARTUP_MAX_MEMBERS) {
    if (!excludeUserId || members.filter((m) => String(m.userId) !== String(excludeUserId)).length >= STARTUP_MAX_MEMBERS) {
      throw ApiError.conflict(`Startup workspaces are limited to ${STARTUP_MAX_MEMBERS} members`);
    }
  }
  const singleSlotRoles = [WORKSPACE_ROLES.MANAGER, WORKSPACE_ROLES.MEMBER, WORKSPACE_ROLES.VIEWER];
  if (newRole && singleSlotRoles.includes(newRole)) {
    const occupied = members.filter(
      (m) => m.workspaceRole === newRole && String(m.userId) !== String(excludeUserId ?? "")
    );
    if (occupied.length > 0) {
      throw ApiError.conflict(`This workspace already has a member with role "${newRole}"`);
    }
  }
}

export function isStartupSector(tenant) {
  return tenant?.sector === "startup";
}
