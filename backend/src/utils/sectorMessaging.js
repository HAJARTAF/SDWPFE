/**
 * Per-sector messaging channel visibility by workspace role.
 * channelKind values must match frontend messagingChannels.ts.
 */
import { WORKSPACE_ROLES } from "./permissions.js";

const ALL = "*";

const SECTOR_MESSAGING = {
  education: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: [],
    [WORKSPACE_ROLES.TEACHER]: [
      "general", "class",
      "dm_teacher_parent", "dm_student_parent", "dm_teacher_student",
    ],
    [WORKSPACE_ROLES.MEMBER]: ["general", "class"],
    [WORKSPACE_ROLES.STUDENT]: [
      "general", "class", "dm_student_parent", "dm_teacher_student",
    ],
    [WORKSPACE_ROLES.VIEWER]: [
      "general", "dm_teacher_parent", "dm_student_parent", "dm_teacher_student",
    ],
  },

  design: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: ["general", "creative", "client", "team"],
    [WORKSPACE_ROLES.MEMBER]: ["general", "creative", "team"],
    [WORKSPACE_ROLES.TEACHER]: ["general", "creative", "team"],
    [WORKSPACE_ROLES.STUDENT]: ["general", "creative"],
    [WORKSPACE_ROLES.VIEWER]: ["general", "client"],
  },

  architecture: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: ["general", "architect_team", "architect_client", "project"],
    [WORKSPACE_ROLES.MEMBER]: ["general", "architect_team", "project"],
    [WORKSPACE_ROLES.TEACHER]: ["general", "architect_team", "project"],
    [WORKSPACE_ROLES.STUDENT]: ["general"],
    [WORKSPACE_ROLES.VIEWER]: ["general", "architect_client", "project"],
  },

  startup: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: ["general", "team", "product"],
    [WORKSPACE_ROLES.MEMBER]: ["general", "team", "product"],
    [WORKSPACE_ROLES.TEACHER]: ["general", "product", "team"],
    [WORKSPACE_ROLES.STUDENT]: ["general", "team"],
    [WORKSPACE_ROLES.VIEWER]: ["general", "investors"],
  },

  hr: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: ["general", "team", "recruitment"],
    [WORKSPACE_ROLES.MEMBER]: ["general", "team", "recruitment"],
    [WORKSPACE_ROLES.TEACHER]: ["general", "team"],
    [WORKSPACE_ROLES.STUDENT]: ["general"],
    [WORKSPACE_ROLES.VIEWER]: ["general"],
  },

  custom: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: ["general", "project", "team"],
    [WORKSPACE_ROLES.MEMBER]: ["general", "project", "team"],
    [WORKSPACE_ROLES.TEACHER]: ["general", "team"],
    [WORKSPACE_ROLES.STUDENT]: ["general"],
    [WORKSPACE_ROLES.VIEWER]: ["general", "project"],
  },
};

/** Canaux en lecture seule (pas d'envoi de messages). */
const READ_ONLY_CHANNELS = {
  education: {
    [WORKSPACE_ROLES.STUDENT]: ["general"],
    [WORKSPACE_ROLES.VIEWER]: ["general"],
  },
  architecture: {
    [WORKSPACE_ROLES.STUDENT]: ["general"],
  },
};

/**
 * @param {string} sector
 * @param {string} workspaceRole
 * @returns {string[] | null} null = all channel kinds allowed
 */
export function getAllowedMessagingChannels(sector, workspaceRole) {
  const resolved = sector === "engineering" || sector === "architecture" ? "custom" : sector;
  const table = SECTOR_MESSAGING[resolved] ?? SECTOR_MESSAGING.custom;
  const vis = table[workspaceRole];
  if (vis === ALL || (Array.isArray(vis) && vis.includes("*"))) return null;
  if (Array.isArray(vis) && vis.length === 0) return [];
  return vis ?? ["general"];
}

/**
 * @param {string} sector
 * @param {string} workspaceRole
 * @param {string} channelKind
 */
export function canAccessMessagingChannel(sector, workspaceRole, channelKind) {
  const allowed = getAllowedMessagingChannels(sector, workspaceRole);
  if (allowed === null) return true;
  if (allowed.length === 0) return false;
  const kind = channelKind || "general";
  return allowed.includes(kind);
}

/**
 * @param {string} sector
 * @param {string} workspaceRole
 * @param {string} channelKind
 */
export function canWriteToMessagingChannel(sector, workspaceRole, channelKind) {
  if (!canAccessMessagingChannel(sector, workspaceRole, channelKind)) return false;
  const readOnly = READ_ONLY_CHANNELS[sector]?.[workspaceRole];
  if (readOnly?.includes(channelKind)) return false;
  return true;
}
