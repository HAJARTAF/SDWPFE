/**
 * Ensures every user has a personal workspace (their own dashboard shell).
 */
import { Workspace } from "../models/Workspace.js";
import { UserWorkspaceAccess } from "../models/UserWorkspaceAccess.js";
import { Conversation } from "../models/Conversation.js";
import {
  WORKSPACE_ROLES,
  DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE,
} from "../utils/permissions.js";
import { getSectorDashboardVisibility } from "../utils/sectorDashboard.js";

/** Personal sandboxes (not shared org workspaces). Hidden from invited members. */
export function isPersonalWorkspace(workspace) {
  return (
    workspace?.type === "other" &&
    typeof workspace?.description === "string" &&
    workspace.description.startsWith("Personal workspace for")
  );
}

/**
 * Create "{name}'s workspace" if the user is not already owner of a personal space.
 * @returns {Promise<import("../models/Workspace.js").Workspace | null>}
 */
export async function ensurePersonalWorkspace(user, tenant) {
  const sector = tenant?.sector || "education";

  const existingOwner = await UserWorkspaceAccess.findOne({
    userId: user._id,
    workspaceRole: WORKSPACE_ROLES.OWNER,
  }).populate("workspaceId");

  if (existingOwner?.workspaceId && !existingOwner.workspaceId.archivedAt) {
    return existingOwner.workspaceId;
  }

  const workspace = await Workspace.create({
    tenantId: user.tenantId,
    name: `Espace — ${user.name}`,
    description: `Personal workspace for ${user.name}`,
    type: "other",
    parentWorkspaceId: null,
    createdBy: user._id,
  });

  const visibility = getSectorDashboardVisibility(sector, WORKSPACE_ROLES.OWNER);

  await UserWorkspaceAccess.create({
    tenantId: user.tenantId,
    userId: user._id,
    workspaceId: workspace._id,
    workspaceRole: WORKSPACE_ROLES.OWNER,
    permissions: DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[WORKSPACE_ROLES.OWNER],
    dashboardVisibility: visibility,
    invitedBy: user._id,
  });

  await Conversation.create({
    tenantId: user.tenantId,
    workspaceId: workspace._id,
    type: "workspace",
    channelKind: "general",
    name: workspace.name,
    participants: [user._id],
    createdBy: user._id,
  });

  console.log(`[workspace] Personal workspace created for ${user.email}: ${workspace.name}`);
  return workspace;
}
