/**
 * Per-sector messaging channel visibility by workspace role.
 * channelKind values must match frontend messagingChannels.ts.
 */
import { WORKSPACE_ROLES } from "./permissions.js";
import { normalizeSector } from "./roles.js";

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

  startup: {
    [WORKSPACE_ROLES.OWNER]: ALL,
    [WORKSPACE_ROLES.ADMIN]: ALL,
    [WORKSPACE_ROLES.MANAGER]: ["general", "team", "project"],
    [WORKSPACE_ROLES.MEMBER]: ["general", "team", "project"],
    [WORKSPACE_ROLES.TEACHER]: ["general", "project", "team"],
    [WORKSPACE_ROLES.STUDENT]: ["general", "team"],
    [WORKSPACE_ROLES.VIEWER]: ["general", "project"],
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
};

/**
 * @param {string} sector
 * @param {string} workspaceRole
 * @returns {string[] | null} null = all channel kinds allowed
 */
export function getAllowedMessagingChannels(sector, workspaceRole) {
  const resolved = normalizeSector(sector);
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
  const resolved = normalizeSector(sector);
  const readOnly = READ_ONLY_CHANNELS[resolved]?.[workspaceRole];
  if (readOnly?.includes(channelKind)) return false;
  return true;
}
