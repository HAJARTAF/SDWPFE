import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Bell, Search, Settings } from "lucide-react";
import { z } from "zod";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getSectorConfig, normalizeSectorId } from "@/modules/sectors/registry";
import { getStartupSidebarForRole } from "@/modules/startup/startupRoles";
import { getHrSidebarForRole } from "@/modules/hr/hrRoles";
import { getCustomSidebarForRole } from "@/modules/custom/customRoles";
import type { SectorConfig, SidebarItem } from "@/modules/sectors/types";
import { DashboardSection } from "@/components/dashboard/sections";
import { useAuth } from "@/lib/auth";
import { api, type AccessInfo, type Workspace, type WorkspaceRole } from "@/lib/api";
import {
  filterSidebarForAccess,
  canAccessView,
  getDefaultViewKey,
  getRoleLabel,
} from "@/modules/sectors/dashboardAccess";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import {
  filterVisibleWorkspaces,
  isTenantPlatformAdmin,
  resolveWorkspaceEntry,
} from "@/lib/workspaceNav";
import { Badge } from "@/components/ui/badge";
import { WorkspaceSwitcher } from "@/components/workspace/WorkspaceSwitcher";
import { WorkspaceSearch } from "@/components/dashboard/WorkspaceSearch";
import { StudentNotificationsDropdown } from "@/components/education/student";
import { StartupNotificationsDropdown } from "@/components/startup";
import type { WorkspaceWithAccess } from "@/lib/api";

/**
 * `?view=<key>` controls which section of the dashboard is rendered.
 * Defaults to `overview`. Unknown values are handled gracefully inside
 * <DashboardSection /> (shows an "Unknown view" panel rather than crashing).
 */
const dashboardSearchSchema = z.object({
  view: z.string().optional().default("overview"),
  /**
   * Optional workspace context. When set, the dashboard scopes its real-data
   * queries to this workspace. When absent, we still render the sector demo
   * view so the marketing previews keep working.
   */
  ws: z.string().optional(),
  /** Deep-link to open a conversation in messaging (optional). */
  conversation: z.string().optional(),
  /** Open a specific class/group admin dashboard */
  groupId: z.string().optional(),
  /** Custom workspace: open Kanban for this project */
  projectId: z.string().optional(),
  /** Preview another role's dashboard (startup, hr, custom) */
  previewRole: z.enum(["manager", "member", "teacher", "student", "viewer"]).optional(),
});

export const Route = createFileRoute("/dashboard/$sector")({
  validateSearch: dashboardSearchSchema,
  // Validate the param early. We don't return the config from the loader
  // because it contains React components (Lucide icons) which TanStack Start
  // can't serialise for SSR hydration. The component re-reads it locally —
  // the registry is just static client code, so this is essentially free.
  beforeLoad: ({ params }) => {
    if (!getSectorConfig(params.sector)) throw notFound();
  },
  head: ({ params }) => {
    const config = getSectorConfig(params.sector);
    return {
      meta: config
        ? [{ title: `${config.name} · SDW` }, { name: "description", content: config.tagline }]
        : [],
    };
  },
  notFoundComponent: () => (
    <div className="flex min-h-screen items-center justify-center">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Unknown sector</h1>
        <Link to="/" className="mt-3 inline-block text-sm text-primary underline">
          Back to home
        </Link>
      </div>
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="flex min-h-screen items-center justify-center">
      <p className="text-sm text-muted-foreground">{error.message}</p>
    </div>
  ),
  component: DashboardPage,
});

function ProfileMenu({
  displayName,
  onSignOut,
}: {
  displayName?: string | null;
  onSignOut: () => void | Promise<void>;
}) {
  const initials = (displayName || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-9 gap-2 px-2">
          <Avatar className="h-7 w-7">
            <AvatarFallback
              className="text-xs"
              style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
            >
              {initials || "?"}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>My account</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {displayName ? (
          <div className="px-2 py-1.5 text-xs text-muted-foreground">{displayName}</div>
        ) : null}
        <DropdownMenuItem asChild>
          <Link to="/app">Workspace home</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            void onSignOut();
          }}
        >
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DashboardPage() {
  const { sector } = Route.useParams();
  const { view, ws, groupId, projectId, conversation, previewRole } = Route.useSearch();
  const navigate = useNavigate();
  const { user, tenant, loading: authLoading, logout } = useAuth();

  /**
   * Logged-in tenants are tied to exactly one sector (chosen at signup).
   * Block navigation to other sectors — URL tampering gets redirected.
   */
  useEffect(() => {
    if (authLoading || !user || !tenant) return;
    const rawSector = tenant.sector as string;
    const tenantSector = normalizeSectorId(rawSector);
    if (tenantSector !== sector) {
      navigate({
        to: "/dashboard/$sector",
        params: { sector: tenantSector },
        search: { view, ws },
        replace: true,
      });
    }
  }, [authLoading, user, tenant, sector, view, ws, navigate]);

  // beforeLoad already validated the param, so this is safe to assert.
  const config = getSectorConfig(sector) as SectorConfig;
  const SectorIcon = config.icon;

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [access, setAccess] = useState<AccessInfo | null>(null);
  const [myWorkspaces, setMyWorkspaces] = useState<WorkspaceWithAccess[]>([]);
  const [wsLoading, setWsLoading] = useState(Boolean(ws && user));

  useEffect(() => {
    if (!ws || !user) {
      setWorkspace(null);
      setAccess(null);
      setWsLoading(false);
      return;
    }
    let cancelled = false;
    setWsLoading(true);
    (async () => {
      try {
        const res = await api.workspaces.get(ws);
        if (!cancelled) {
          setWorkspace(res.workspace);
          setAccess(res.access);
        }
      } catch {
        if (!cancelled) {
          setWorkspace(null);
          setAccess(null);
        }
      } finally {
        if (!cancelled) setWsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ws, user]);

  useEffect(() => {
    if (!user) {
      setMyWorkspaces([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await api.users.me.workspaces();
        if (!cancelled) setMyWorkspaces(res.workspaces);
      } catch {
        if (!cancelled) setMyWorkspaces([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  /** Contributors cannot browse the dashboard without ?ws= — send them to their workspace. */
  useEffect(() => {
    if (authLoading || !user || !tenant || ws) return;
    if (isTenantPlatformAdmin(user)) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await api.users.me.workspaces();
        if (cancelled) return;
        const visible = filterVisibleWorkspaces(res.workspaces, user);
        if (visible.length === 1) {
          const dest = resolveWorkspaceEntry(tenant, res.workspaces, user);
          if (dest.to !== "/app") {
            navigate({ ...dest, search: { ...dest.search, view }, replace: true });
          } else {
            navigate({ to: "/app", replace: true });
          }
        } else {
          navigate({ to: "/app", replace: true });
        }
      } catch {
        if (!cancelled) navigate({ to: "/app", replace: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, tenant, ws, view, navigate]);

  /** Block access to a workspace the user is not a member of (URL tampering). */
  useEffect(() => {
    if (!ws || !user || wsLoading) return;
    if (access) return;
    if (isTenantPlatformAdmin(user)) return;
    navigate({ to: "/app", replace: true });
  }, [ws, user, access, wsLoading, navigate]);

  const isDemo = !ws || !user;
  const navUnrestricted = isDemo || wsLoading;
  const workspaceRole: WorkspaceRole | "tenant-admin" = navUnrestricted
    ? "tenant-admin"
    : (access?.workspaceRole ?? "member");

  const navOpts = useMemo(
    () => ({
      sectorId: config.id,
      workspaceRole,
      dashboardVisibility: navUnrestricted ? ["*"] : access?.dashboardVisibility,
      enabledModules: workspace?.dashboardConfig?.enabledModules,
    }),
    [
      config.id,
      workspaceRole,
      navUnrestricted,
      access?.dashboardVisibility,
      workspace?.dashboardConfig?.enabledModules,
    ],
  );

  const effectiveRoleForNav: WorkspaceRole | "tenant-admin" = useMemo(() => {
    if ((config.id === "startup" || config.id === "hr" || config.id === "custom") && previewRole) {
      return previewRole;
    }
    return workspaceRole;
  }, [config.id, previewRole, workspaceRole]);

  const startupSidebar = useMemo(() => {
    if (config.id !== "startup") return null;
    return getStartupSidebarForRole(effectiveRoleForNav).map((item) => ({
      key: item.key,
      label: item.label,
      icon: item.icon,
    }));
  }, [config.id, effectiveRoleForNav]);

  const hrSidebar = useMemo(() => {
    if (config.id !== "hr") return null;
    return getHrSidebarForRole(effectiveRoleForNav).map((item) => ({
      key: item.key,
      label: item.label,
      icon: item.icon,
    }));
  }, [config.id, effectiveRoleForNav]);

  const customSidebar = useMemo(() => {
    if (config.id !== "custom") return null;
    return getCustomSidebarForRole(effectiveRoleForNav).map((item) => ({
      key: item.key,
      label: item.label,
      icon: item.icon,
    }));
  }, [config.id, effectiveRoleForNav]);

  const visibleSidebar = useMemo(() => {
    const base = startupSidebar ?? hrSidebar ?? customSidebar ?? config.sidebar;
    return filterSidebarForAccess(base, {
      ...navOpts,
      sectorId: config.id,
      workspaceRole: effectiveRoleForNav,
    });
  }, [
    startupSidebar,
    hrSidebar,
    customSidebar,
    config.sidebar,
    config.id,
    navOpts,
    effectiveRoleForNav,
  ]);

  const sidebarForDefaultView = useMemo(
    () => startupSidebar ?? hrSidebar ?? customSidebar ?? config.sidebar,
    [startupSidebar, hrSidebar, customSidebar, config.sidebar],
  );

  const activeWorkspaceId = ws ?? workspace?.id;

  const showSettings = canAccessView("settings", navOpts);
  const settingsInSidebar = visibleSidebar.some((item) => item.key === "settings");
  const showSettingsFooter = showSettings && !settingsInSidebar;

  useEffect(() => {
    if (!ws || !user || wsLoading || !access) return;
    if (view === "settings" && !showSettings) {
      navigate({
        to: "/dashboard/$sector",
        params: { sector: config.id },
        search: {
          view: getDefaultViewKey(sidebarForDefaultView, {
            ...navOpts,
            workspaceRole: effectiveRoleForNav,
          }),
          ws,
        },
        replace: true,
      });
      return;
    }
    if (view !== "settings" && !canAccessView(view, navOpts)) {
      navigate({
        to: "/dashboard/$sector",
        params: { sector: config.id },
        search: {
          view: getDefaultViewKey(sidebarForDefaultView, {
            ...navOpts,
            workspaceRole: effectiveRoleForNav,
          }),
          ws,
        },
        replace: true,
      });
    }
  }, [
    view,
    ws,
    user,
    wsLoading,
    access,
    showSettings,
    navigate,
    config.id,
    sidebarForDefaultView,
    navOpts,
    effectiveRoleForNav,
  ]);

  const workspaceContext: WorkspaceContext | undefined = useMemo(() => {
    if (!workspace || !access) return undefined;
    const role = (workspaceRole === "tenant-admin" ? "owner" : workspaceRole) as WorkspaceRole;
    return {
      workspace,
      access,
      workspaceRole: role,
      roleLabel: access.roleLabel ?? getRoleLabel(config.id, role),
      sectorId: config.id,
    };
  }, [workspace, access, workspaceRole, config.id]);

  // Sector-themed CSS vars on the entire shell
  const themeStyle = {
    ["--sector-primary" as string]: config.theme.primary,
    ["--sector-primary-fg" as string]: config.theme.primaryFg,
    ["--sector-accent" as string]: config.theme.accent,
    ["--sector-glow" as string]: config.theme.glow,
  };

  return (
    <div style={themeStyle} data-sector={config.id}>
      <SidebarProvider>
        <div className="flex min-h-screen w-full bg-background">
          {/* Sidebar */}
          <Sidebar collapsible="icon">
            <SidebarHeader className="border-b border-sidebar-border">
              <Link
                to={user && tenant ? "/app" : "/"}
                className="flex items-center gap-2 px-2 py-1.5"
              >
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
                  style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
                >
                  <SectorIcon className="h-4 w-4" />
                </div>
                <div className="min-w-0 group-data-[collapsible=icon]:hidden">
                  <div className="truncate text-sm font-semibold">{config.name}</div>
                  <div className="truncate text-xs text-muted-foreground">SDW workspace</div>
                </div>
              </Link>
            </SidebarHeader>

            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupLabel>{workspace ? workspace.name : "Workspace"}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {visibleSidebar.map((item: SidebarItem) => {
                      const Icon = item.icon;
                      const active = item.key === view;
                      return (
                        <SidebarMenuItem key={item.key}>
                          <SidebarMenuButton
                            asChild
                            isActive={active}
                            className={
                              active
                                ? "data-[active=true]:bg-[var(--sector-glow)] data-[active=true]:text-[var(--sector-primary)] data-[active=true]:font-medium"
                                : ""
                            }
                          >
                            <Link
                              to="/dashboard/$sector"
                              params={{ sector: config.id }}
                              search={{ view: item.key, ...(ws ? { ws } : {}) }}
                            >
                              <Icon className="h-4 w-4" />
                              <span>{item.label}</span>
                            </Link>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </SidebarContent>

            {showSettingsFooter ? (
              <SidebarFooter className="border-t border-sidebar-border">
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={view === "settings"}
                      className={
                        view === "settings"
                          ? "data-[active=true]:bg-[var(--sector-glow)] data-[active=true]:text-[var(--sector-primary)] data-[active=true]:font-medium"
                          : ""
                      }
                    >
                      <Link
                        to="/dashboard/$sector"
                        params={{ sector: config.id }}
                        search={{
                          view: "settings",
                          ...(activeWorkspaceId ? { ws: activeWorkspaceId } : {}),
                        }}
                      >
                        <Settings className="h-4 w-4" />
                        <span>Settings</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarFooter>
            ) : null}
          </Sidebar>

          {/* Main */}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Topbar */}
            <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur">
              <SidebarTrigger />

              {/* Current sector only — tenants cannot switch to another sector's dashboard */}
              <div className="flex items-center gap-2 px-2 py-1">
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded"
                  style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
                >
                  <SectorIcon className="h-3.5 w-3.5" />
                </span>
                <span className="truncate text-sm font-medium">{config.name}</span>
              </div>
              {ws && user ? (
                <WorkspaceSwitcher
                  sector={config.id}
                  currentWorkspaceId={ws}
                  workspaces={myWorkspaces}
                  user={user}
                  currentWorkspaceName={workspace?.name}
                />
              ) : null}
              {workspaceContext ? (
                <Badge variant="secondary" className="hidden text-[10px] sm:inline-flex">
                  {workspaceContext.roleLabel}
                </Badge>
              ) : null}

              {ws ? (
                <WorkspaceSearch
                  workspaceId={ws}
                  sector={config.id}
                  className="ml-auto hidden max-w-xs flex-1 md:block"
                />
              ) : (
                <div className="relative ml-auto hidden max-w-xs flex-1 md:block">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input placeholder="Search…" className="h-9 pl-8" disabled />
                </div>
              )}

              {config.id === "education" && workspaceContext?.workspaceRole === "student" && ws ? (
                <StudentNotificationsDropdown workspaceId={ws} sector={config.id} />
              ) : config.id === "startup" && ws ? (
                <StartupNotificationsDropdown workspaceId={ws} sector={config.id} />
              ) : (
                <Button variant="ghost" size="icon" className="relative">
                  <Bell className="h-4 w-4" />
                </Button>
              )}

              {/* Profile */}
              <ProfileMenu
                displayName={user?.name}
                onSignOut={async () => {
                  await logout();
                  navigate({ to: "/" });
                }}
              />
            </header>

            {/* Content — switches based on ?view= */}
            <main className="flex-1 space-y-6 p-4 md:p-6">
              {wsLoading ? (
                <p className="text-sm text-muted-foreground">Loading your workspace…</p>
              ) : (
                <DashboardSection
                  config={config}
                  viewKey={view}
                  workspaceId={activeWorkspaceId}
                  workspaceContext={workspaceContext}
                  groupId={groupId}
                  projectId={projectId}
                  conversationId={conversation}
                  previewRole={previewRole}
                  navRole={effectiveRoleForNav}
                />
              )}
            </main>
          </div>
        </div>
      </SidebarProvider>
    </div>
  );
}
