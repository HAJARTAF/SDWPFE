/**
 * Central access envelope: role + permissions + responsibilities + visibility + messaging scope.
 */
import { ROLES } from "../utils/roles.js";
import { PERMISSIONS } from "../utils/permissions.js";
import {
  getSectorDashboardVisibility,
  getSectorRoleLabel,
  normalizeDashboardVisibility,
} from "../utils/sectorDashboard.js";
import { getAllowedMessagingChannels } from "../utils/sectorMessaging.js";
import { getDefaultResponsibilities, RESPONSIBILITY_META } from "../utils/responsibilities.js";

export function isTenantPlatformAdmin(user) {
  return user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN;
}

/**
 * Build the effective access object returned to clients and attached on req.effectiveAccess.
 */
export function buildWorkspaceAccessEnvelope({
  user,
  tenant,
  workspace,
  workspaceAccess,
  isImplicit = false,
}) {
  const sector = tenant?.sector ?? "education";
  const workspaceRole = isImplicit
    ? "owner"
    : workspaceAccess?.workspaceRole ?? "member";

  const permissions = isImplicit
    ? ["*"]
    : workspaceAccess?.permissions?.length
      ? workspaceAccess.permissions
      : [];

  const responsibilities = isImplicit
    ? getDefaultResponsibilities(sector, "owner")
    : workspaceAccess?.responsibilities?.length
      ? workspaceAccess.responsibilities
      : getDefaultResponsibilities(sector, workspaceRole);

  let dashboardVisibility = isImplicit
    ? ["*"]
    : workspaceAccess?.dashboardVisibility;
  if (!isImplicit) {
    dashboardVisibility = normalizeDashboardVisibility(
      sector,
      workspaceRole,
      dashboardVisibility?.length
        ? dashboardVisibility
        : getSectorDashboardVisibility(sector, workspaceRole)
    );
  }

  const messagingChannels = getAllowedMessagingChannels(sector, workspaceRole);

  const has = (perm) => isImplicit || permissions.includes("*") || permissions.includes(perm);

  return {
    workspaceRole: isImplicit ? "tenant-admin" : workspaceRole,
    roleLabel: isImplicit
      ? "Administrateur tenant"
      : getSectorRoleLabel(sector, workspaceRole),
    permissions,
    responsibilities,
    responsibilityDetails: responsibilities.map((key) => ({
      key,
      ...(RESPONSIBILITY_META[key] ?? { name: key, description: "", module: "general" }),
    })),
    dashboardVisibility,
    messagingChannels,
    teachingCourses: workspaceAccess?.teachingCourses ?? [],
    capabilities: {
      manageWorkspace: has(PERMISSIONS.WORKSPACE_MANAGE) || isImplicit,
      inviteMembers: has(PERMISSIONS.WORKSPACE_INVITE) || isImplicit,
      tasksWrite: has(PERMISSIONS.TASKS_WRITE) || isImplicit,
      docsWrite: has(PERMISSIONS.DOCS_WRITE) || isImplicit,
      calendarWrite: has(PERMISSIONS.CALENDAR_WRITE) || isImplicit,
      messagesSend: has(PERMISSIONS.MESSAGES_SEND) || isImplicit,
      analyticsView: has(PERMISSIONS.ANALYTICS_VIEW) || isImplicit,
      gradesManage: has(PERMISSIONS.GRADES_MANAGE) || isImplicit,
    },
    scope: {
      tenantId: String(tenant?._id ?? workspace?.tenantId ?? ""),
      workspaceId: String(workspace?._id ?? workspace?.id ?? ""),
      sector,
    },
  };
}
