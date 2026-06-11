/**
 * Central access envelope: role + permissions + responsibilities + visibility + messaging scope.
 */
import { ROLES } from "../utils/roles.js";
import {
  PERMISSIONS,
  DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE,
  WORKSPACE_ROLES,
} from "../utils/permissions.js";

const ROADMAP_PERMISSIONS = [
  PERMISSIONS.ROADMAP_READ,
  PERMISSIONS.ROADMAP_CONTRIBUTE,
  PERMISSIONS.ROADMAP_WRITE,
  PERMISSIONS.ROADMAP_MANAGE,
];

/** Backfill roadmap perms for memberships created before the Roadmap module shipped. */
function mergeRoadmapPermissions(stored, workspaceRole) {
  const list = [...(stored ?? [])];
  if (list.includes("*")) return list;
  const role = workspaceRole ?? WORKSPACE_ROLES.MEMBER;
  const roleDefaults = DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[role] ?? [];
  const set = new Set(list);
  for (const perm of ROADMAP_PERMISSIONS) {
    if (roleDefaults.includes(perm)) set.add(perm);
  }
  return [...set];
}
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
      ? mergeRoadmapPermissions(workspaceAccess.permissions, workspaceRole)
      : DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[workspaceRole] ??
        DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[WORKSPACE_ROLES.MEMBER] ??
        [];

  const responsibilities = isImplicit
    ? getDefaultResponsibilities(sector, "owner")
    : workspaceAccess?.responsibilities?.length
      ? workspaceAccess.responsibilities
      : getDefaultResponsibilities(sector, workspaceRole);

  let dashboardVisibility = isImplicit
    ? ["*"]
    : workspaceAccess?.dashboardVisibility;
  if (!isImplicit) {
    const canonical = getSectorDashboardVisibility(sector, workspaceRole);
    const base = dashboardVisibility?.length ? dashboardVisibility : canonical;
    const mergedVis = new Set(normalizeDashboardVisibility(sector, workspaceRole, base));
    if (!mergedVis.has("*") && !canonical.includes("*")) {
      for (const key of canonical) {
        if (key !== "*") mergedVis.add(key);
      }
    }
    dashboardVisibility = [...mergedVis];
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
      roadmapRead: has(PERMISSIONS.ROADMAP_READ) || isImplicit,
      roadmapWrite:
        has(PERMISSIONS.ROADMAP_WRITE) || has(PERMISSIONS.ROADMAP_MANAGE) || isImplicit,
      roadmapContribute:
        has(PERMISSIONS.ROADMAP_CONTRIBUTE) ||
        has(PERMISSIONS.ROADMAP_WRITE) ||
        has(PERMISSIONS.ROADMAP_MANAGE) ||
        isImplicit,
    },
    scope: {
      tenantId: String(tenant?._id ?? workspace?.tenantId ?? ""),
      workspaceId: String(workspace?._id ?? workspace?.id ?? ""),
      sector,
    },
  };
}
