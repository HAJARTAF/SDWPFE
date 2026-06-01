import type { Tenant, User, Workspace, WorkspaceWithAccess } from "./api";

export function isTenantPlatformAdmin(user: User | null | undefined): boolean {
  return user?.role === "Admin" || user?.role === "SuperAdmin";
}

/** Personal sandbox — not a shared org workspace (matches backend). */
export function isPersonalWorkspace(workspace: Workspace): boolean {
  return (
    workspace.type === "other" &&
    typeof workspace.description === "string" &&
    workspace.description.startsWith("Personal workspace for")
  );
}

/** Workspaces the user may open (excludes personal sandboxes for non-admins). */
export function filterVisibleWorkspaces(
  list: WorkspaceWithAccess[],
  user: User | null | undefined,
): WorkspaceWithAccess[] {
  if (isTenantPlatformAdmin(user)) return list;
  return list.filter((w) => !isPersonalWorkspace(w.workspace));
}

export type WorkspaceDashboardTarget = {
  to: "/dashboard/$sector";
  params: { sector: Tenant["sector"] };
  search: { view: "overview"; ws: string };
};

/** Where to send a user after login / invite accept. */
export function resolveWorkspaceEntry(
  tenant: Tenant,
  workspaces: WorkspaceWithAccess[],
  user: User | null | undefined,
): { to: "/app" } | WorkspaceDashboardTarget {
  const visible = filterVisibleWorkspaces(workspaces, user);

  if (visible.length === 1) {
    return {
      to: "/dashboard/$sector",
      params: { sector: tenant.sector },
      search: { view: "overview", ws: visible[0].workspace.id },
    };
  }

  return { to: "/app" };
}
