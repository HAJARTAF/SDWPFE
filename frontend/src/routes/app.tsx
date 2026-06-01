import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Building2,
  LogOut,
  Plus,
  Users,
  Mail,
  ChevronRight,
  GraduationCap,
  Briefcase,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { RequireAuth, useAuth } from "@/lib/auth";
import {
  api,
  ApiClientError,
  type Invitation,
  type WorkspaceType,
  type WorkspaceWithAccess,
  type Tenant,
  type WorkspaceRole,
} from "@/lib/api";
import { getInviteRoleOptions } from "@/modules/sectors/inviteRoles";
import { getInviteDashboardVisibility, getRoleLabel } from "@/modules/sectors/dashboardAccess";
import type { SectorId } from "@/modules/sectors/types";
import {
  filterVisibleWorkspaces,
  isPersonalWorkspace,
  isTenantPlatformAdmin,
  resolveWorkspaceEntry,
} from "@/lib/workspaceNav";
import { HubSummary } from "@/components/workspace/HubSummary";
import type { UserHubResponse } from "@/lib/api";

/**
 * Authenticated home / dashboard hub.
 *
 * Shows the company info, "my workspaces" list (driven by
 * GET /api/users/me/workspaces), and admin-only controls to create
 * workspaces and invite users.
 *
 * Each workspace card links into the existing sector dashboards via
 * `/dashboard/$sector?ws=<workspaceId>` so the sector-themed UI keeps
 * working unchanged while real data starts flowing in.
 */
export const Route = createFileRoute("/app")({
  head: () => ({ meta: [{ title: "My workspace — SDW" }] }),
  component: () => (
    <RequireAuth>
      <AppHome />
    </RequireAuth>
  ),
});

function AppHome() {
  const { user, tenant, logout } = useAuth();
  const navigate = useNavigate();

  const [workspaces, setWorkspaces] = useState<WorkspaceWithAccess[] | null>(null);
  const [hub, setHub] = useState<UserHubResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showCreateWs, setShowCreateWs] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [recentInvite, setRecentInvite] = useState<Invitation | null>(null);

  const isTenantAdmin = isTenantPlatformAdmin(user);

  async function reloadWorkspaces() {
    try {
      const [wsRes, hubRes] = await Promise.all([api.users.me.workspaces(), api.users.me.hub()]);
      setWorkspaces(wsRes.workspaces);
      setHub(hubRes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not load workspaces.");
    }
  }

  useEffect(() => {
    reloadWorkspaces();
  }, []);

  /** Contributors with one assigned workspace go straight to their dashboard. */
  useEffect(() => {
    if (!tenant || !user || workspaces === null || isTenantAdmin) return;
    const visible = filterVisibleWorkspaces(workspaces, user);
    if (visible.length === 1) {
      const dest = resolveWorkspaceEntry(tenant, workspaces, user);
      if (dest.to !== "/app") navigate(dest);
    }
  }, [tenant, user, workspaces, isTenantAdmin, navigate]);

  async function onLogout() {
    await logout();
    navigate({ to: "/" });
  }

  const initials = (user?.name || "?")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Link to="/" className="text-lg font-semibold tracking-tight">
              SDW
            </Link>
            <span className="text-muted-foreground">·</span>
            <span className="text-sm font-medium">{tenant?.companyName || "Your company"}</span>
            {tenant?.sector && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize text-muted-foreground">
                {tenant.sector}
              </span>
            )}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="flex items-center gap-2">
                <Avatar className="h-7 w-7">
                  <AvatarFallback>{initials}</AvatarFallback>
                </Avatar>
                <span className="hidden text-sm font-medium sm:inline">{user?.name}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>
                <div className="text-sm font-medium">{user?.name}</div>
                <div className="text-xs text-muted-foreground">{user?.email}</div>
                <div className="mt-1 text-xs text-muted-foreground">Role: {user?.role}</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onLogout}>
                <LogOut className="mr-2 h-4 w-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              Welcome{user?.name ? `, ${user.name.split(" ")[0]}` : ""}.
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isTenantAdmin
                ? "You're the admin here. Create workspaces and invite teammates to get started."
                : "Pick a workspace below to jump in."}
            </p>
          </div>
          {isTenantAdmin && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setShowInvite(true)}>
                <Mail className="mr-2 h-4 w-4" /> Invite user
              </Button>
              <Button onClick={() => setShowCreateWs(true)}>
                <Plus className="mr-2 h-4 w-4" /> New workspace
              </Button>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-6 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        {hub && <HubSummary summary={hub.summary} />}

        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Your workspaces
          </h2>

          {workspaces === null ? (
            <div className="mt-4 text-sm text-muted-foreground">Loading workspaces…</div>
          ) : filterVisibleWorkspaces(workspaces, user).length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-border p-10 text-center">
              <Layers className="mx-auto h-8 w-8 text-muted-foreground" />
              <h3 className="mt-3 font-semibold">No workspaces yet</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {isTenantAdmin
                  ? "Create your first workspace to start organising your teams."
                  : "Your admin hasn't given you access to a workspace yet. Try again later or contact your admin."}
              </p>
              {isTenantAdmin && (
                <div className="mt-4">
                  <Button onClick={() => setShowCreateWs(true)}>
                    <Plus className="mr-2 h-4 w-4" /> Create workspace
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filterVisibleWorkspaces(workspaces, user).map((w) => (
                <WorkspaceCard key={w.workspace.id} ws={w} sector={tenant?.sector || "education"} />
              ))}
            </div>
          )}
        </section>
      </main>

      {showCreateWs && tenant && (
        <CreateWorkspaceModal
          onClose={() => setShowCreateWs(false)}
          onCreated={() => {
            setShowCreateWs(false);
            reloadWorkspaces();
          }}
        />
      )}

      {showInvite && (
        <InviteUserModal
          tenantSector={tenant?.sector ?? "education"}
          workspaces={workspaces || []}
          onClose={() => setShowInvite(false)}
          onCreated={(inv) => {
            setRecentInvite(inv);
            setShowInvite(false);
          }}
        />
      )}

      {recentInvite && (
        <InvitationReadyModal invitation={recentInvite} onClose={() => setRecentInvite(null)} />
      )}
    </div>
  );
}

/* ----------------- workspace card ----------------- */

function WorkspaceCard({ ws, sector }: { ws: WorkspaceWithAccess; sector: string }) {
  const { workspace, access } = ws;
  const Icon =
    workspace.type === "class" || workspace.type === "grade"
      ? GraduationCap
      : workspace.type === "team"
        ? Users
        : Briefcase;

  return (
    <Link
      to="/dashboard/$sector"
      params={{ sector }}
      search={{ view: "overview", ws: workspace.id }}
      className="group flex flex-col rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary/40 hover:bg-accent/40"
    >
      <div className="flex items-start justify-between">
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </div>
      <h3 className="mt-3 font-semibold">{workspace.name}</h3>
      {workspace.description && (
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{workspace.description}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="rounded-full bg-muted px-2 py-0.5 capitalize">{workspace.type}</span>
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">
          {access.roleLabel ??
            (access.workspaceRole === "tenant-admin"
              ? "Admin"
              : getRoleLabel(sector as SectorId, access.workspaceRole))}
        </span>
      </div>
    </Link>
  );
}

/* ----------------- create workspace modal ----------------- */

const WORKSPACE_TYPES: Array<{ value: WorkspaceType; label: string; hint: string }> = [
  { value: "department", label: "Department", hint: "Top-level, e.g. Computer Science" },
  { value: "team", label: "Team", hint: "Cross-functional team / squad" },
  { value: "class", label: "Class", hint: "A teaching class (education)" },
  { value: "grade", label: "Grade", hint: "A year group (education)" },
  { value: "group", label: "Group", hint: "Ad-hoc group" },
];

function CreateWorkspaceModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<WorkspaceType>("department");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.workspaces.create({
        name: name.trim(),
        description: description.trim() || undefined,
        type,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not create workspace.");
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New workspace" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="text-sm font-medium" htmlFor="ws-name">
            Name
          </label>
          <Input
            id="ws-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={submitting}
            className="mt-1"
            placeholder="Computer Science"
          />
        </div>
        <div>
          <label className="text-sm font-medium" htmlFor="ws-desc">
            Description (optional)
          </label>
          <Input
            id="ws-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={submitting}
            className="mt-1"
            placeholder="What this workspace is for"
          />
        </div>
        <div>
          <label className="text-sm font-medium">Type</label>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {WORKSPACE_TYPES.map((t) => {
              const selected = type === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setType(t.value)}
                  disabled={submitting}
                  className={[
                    "rounded-md border px-3 py-2 text-left transition-colors",
                    selected
                      ? "border-primary bg-primary/10 ring-1 ring-primary"
                      : "border-border hover:border-primary/40 hover:bg-accent",
                  ].join(" ")}
                >
                  <div className="text-sm font-medium">{t.label}</div>
                  <div className="text-xs text-muted-foreground">{t.hint}</div>
                </button>
              );
            })}
          </div>
        </div>
        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Creating…" : "Create"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ----------------- invite user modal ----------------- */

function InviteUserModal({
  tenantSector,
  workspaces,
  onClose,
  onCreated,
}: {
  tenantSector: Tenant["sector"];
  workspaces: WorkspaceWithAccess[];
  onClose: () => void;
  onCreated: (inv: Invitation) => void;
}) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [selectedWs, setSelectedWs] = useState<string>(""); // workspaceId
  const [role, setRole] = useState<WorkspaceRole>("member");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const orgWorkspaces = useMemo(
    () => workspaces.filter((w) => !isPersonalWorkspace(w.workspace)),
    [workspaces],
  );

  const selectedWorkspace = useMemo(
    () => orgWorkspaces.find((w) => w.workspace.id === selectedWs)?.workspace,
    [orgWorkspaces, selectedWs],
  );

  useEffect(() => {
    if (!selectedWs && orgWorkspaces.length > 0) {
      setSelectedWs(orgWorkspaces[0].workspace.id);
    }
  }, [orgWorkspaces, selectedWs]);

  const roleOptions = useMemo(
    () => getInviteRoleOptions(tenantSector, selectedWorkspace?.type),
    [tenantSector, selectedWorkspace?.type],
  );

  useEffect(() => {
    if (!selectedWs || roleOptions.length === 0) return;
    if (!roleOptions.some((o) => o.value === role)) {
      setRole(roleOptions[0].value);
    }
  }, [selectedWs, roleOptions, role]);

  const sectorLabel = {
    education: "Education",
    design: "Custom Workspace",
    startup: "Startup / Tech",
    custom: "Custom Workspace",
  }[tenantSector];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedWs) {
      setError("Sélectionnez un workspace — l'invité n'aura accès qu'à celui-ci.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.invitations.create({
        email: email.trim(),
        name: name.trim() || undefined,
        role: "Contributor",
        workspaceAccess: [
          {
            workspaceId: selectedWs,
            workspaceRole: role,
            dashboardVisibility: getInviteDashboardVisibility(tenantSector, role),
          },
        ],
      });
      onCreated({
        ...res.invitation,
        emailSent: res.emailSent,
        emailError: res.emailError,
      });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not send invitation.");
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Invite a user" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="text-sm font-medium" htmlFor="inv-email">
            Email
          </label>
          <Input
            id="inv-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={submitting}
            className="mt-1"
            placeholder="alice@school.edu"
          />
        </div>
        <div>
          <label className="text-sm font-medium" htmlFor="inv-name">
            Name (optional)
          </label>
          <Input
            id="inv-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={submitting}
            className="mt-1"
            placeholder="Alice Turner"
          />
        </div>

        <div>
          <label className="text-sm font-medium" htmlFor="inv-ws">
            Workspace
          </label>
          <select
            id="inv-ws"
            value={selectedWs}
            onChange={(e) => setSelectedWs(e.target.value)}
            required
            disabled={submitting || orgWorkspaces.length === 0}
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            {orgWorkspaces.length === 0 ? (
              <option value="">— Créez d'abord un workspace partagé —</option>
            ) : null}
            {orgWorkspaces.map(({ workspace }) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name} ({workspace.type})
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-muted-foreground">
            L'invité n'aura accès qu'à ce workspace. Organisation :{" "}
            <span className="font-medium text-foreground">{sectorLabel}</span>.
          </p>
        </div>

        {selectedWs && (
          <div>
            <label className="text-sm font-medium" htmlFor="inv-role">
              Role in this workspace
            </label>
            <select
              id="inv-role"
              value={role}
              onChange={(e) => setRole(e.target.value as WorkspaceRole)}
              disabled={submitting}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              {roleOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {roleOptions.find((o) => o.value === role)?.description}
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Creating invite…" : "Send invitation"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ----------------- invitation-ready modal ----------------- */

function InvitationReadyModal({
  invitation,
  onClose,
}: {
  invitation: Invitation;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const url = invitation.acceptUrl || "";

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard might be unavailable; fall through */
    }
  }

  return (
    <Modal title="Invitation created" onClose={onClose}>
      {invitation.emailSent ? (
        <p className="text-sm text-muted-foreground">
          An email was sent to{" "}
          <span className="font-medium text-foreground">{invitation.email}</span> with a button to
          accept the invitation. They can also use the link below.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {invitation.emailError ? (
            <>
              Could not send email ({invitation.emailError}). Share this link with{" "}
              <span className="font-medium text-foreground">{invitation.email}</span> manually.
            </>
          ) : (
            <>
              Email is not configured on the server. Share this link with{" "}
              <span className="font-medium text-foreground">{invitation.email}</span> directly.
            </>
          )}
        </p>
      )}
      <div className="mt-4 rounded-md border border-border bg-muted/30 p-3">
        <code className="block break-all text-xs">{url}</code>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={copy}>
          {copied ? "Copied!" : "Copy link"}
        </Button>
        <Button onClick={onClose}>Done</Button>
      </div>
    </Modal>
  );
}

/* ----------------- modal shell ----------------- */

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg border border-border bg-card p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button variant="ghost" size="sm" onClick={onClose}>
            ✕
          </Button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
