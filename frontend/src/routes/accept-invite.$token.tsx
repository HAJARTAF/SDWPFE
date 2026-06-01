import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Building2, Mail, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth";
import { api, ApiClientError, type Invitation, type Tenant, type WorkspaceRole } from "@/lib/api";
import { resolveWorkspaceEntry } from "@/lib/workspaceNav";
import { getRoleLabel } from "@/modules/sectors/dashboardAccess";
import type { SectorId } from "@/modules/sectors/types";

/**
 * Public invitation acceptance page.
 *
 * 1. Load invitation details by token (no auth).
 * 2. Show company, workspaces, and roles before the user sets a password.
 * 3. POST accept → creates account + workspace access → logs in.
 */
export const Route = createFileRoute("/accept-invite/$token")({
  head: () => ({ meta: [{ title: "Accept invitation — SDW" }] }),
  component: AcceptInvitePage,
});

type Status = "loading" | "invalid" | "ready" | "submitting";

function inviterName(invitedBy: Invitation["invitedBy"]): string {
  if (typeof invitedBy === "object" && invitedBy?.name) return invitedBy.name;
  return "Your administrator";
}

function AcceptInvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const { applyAuth } = useAuth();

  const [status, setStatus] = useState<Status>("loading");
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.invitations.getByToken(token);
        if (cancelled) return;
        setInvitation(res.invitation);
        setName(res.invitation.name ?? "");
        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        setStatus("invalid");
        setError(
          err instanceof ApiClientError
            ? err.message
            : "This invitation link is invalid or has expired.",
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }
    setError(null);
    setStatus("submitting");
    try {
      const res = await api.invitations.accept({
        token,
        password,
        name: name.trim() || undefined,
      });
      applyAuth(res);
      const { workspaces } = await api.users.me.workspaces();
      if (res.tenant) {
        navigate(resolveWorkspaceEntry(res.tenant, workspaces, res.user));
      } else {
        navigate({ to: "/app" });
      }
    } catch (err) {
      setStatus("ready");
      setError(
        err instanceof ApiClientError
          ? err.status === 0
            ? "Cannot reach the API. Ensure the backend is running and restart the frontend dev server."
            : err.message
          : "Could not accept invitation.",
      );
    }
  }

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Loading your invitation…</p>
      </div>
    );
  }

  if (status === "invalid" || !invitation) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold tracking-tight">Invitation unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {error || "This invitation link is no longer valid."}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Links expire after 7 days or if revoked by an admin.
          </p>
          <Button asChild className="mt-6">
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
      </div>
    );
  }

  const tenant = invitation.tenant;
  const sector = (tenant?.sector ?? "education") as SectorId;
  const workspaceList = invitation.workspaces ?? [];

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-lg rounded-lg border border-border bg-card p-8 shadow-sm">
        <Link
          to="/"
          className="text-sm font-semibold tracking-tight text-muted-foreground hover:text-foreground"
        >
          ← SDW
        </Link>

        <div className="mt-4 flex items-center gap-2 text-primary">
          <UserPlus className="h-5 w-5" />
          <span className="text-sm font-medium">Workspace invitation</span>
        </div>

        <h1 className="mt-2 text-2xl font-bold tracking-tight">Join your team</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{inviterName(invitation.invitedBy)}</span>{" "}
          invited you to join
          {tenant ? (
            <>
              {" "}
              <span className="font-medium text-foreground">{tenant.companyName}</span>
            </>
          ) : null}
          .
        </p>

        {tenant && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="gap-1">
              <Building2 className="h-3 w-3" />
              {tenant.companyName}
            </Badge>
            <Badge variant="outline" className="capitalize">
              {tenant.sector}
            </Badge>
          </div>
        )}

        {workspaceList.length > 0 && (
          <div className="mt-6 rounded-md border border-border bg-muted/30 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              You will have access to
            </p>
            <ul className="mt-3 space-y-2">
              {workspaceList.map((ws) => {
                const access = invitation.workspaceAccess.find(
                  (a) => String(a.workspaceId) === String(ws.id),
                );
                const role = access?.workspaceRole ?? "member";
                return (
                  <li
                    key={ws.id}
                    className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm"
                  >
                    <div>
                      <div className="font-medium">{ws.name}</div>
                      <div className="text-xs capitalize text-muted-foreground">{ws.type}</div>
                    </div>
                    <Badge variant="secondary">{getRoleLabel(sector, role as WorkspaceRole)}</Badge>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              You will only see these workspaces — not the entire company.
            </p>
          </div>
        )}

        <div className="mt-4 flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-muted-foreground">
          <Mail className="h-4 w-4 shrink-0" />
          <span>{invitation.email}</span>
        </div>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="inv-accept-name" className="text-sm font-medium">
              Your name
            </label>
            <Input
              id="inv-accept-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={status === "submitting"}
              className="mt-1"
              placeholder="Alice Turner"
            />
          </div>

          <div>
            <label htmlFor="inv-accept-password" className="text-sm font-medium">
              Create password
            </label>
            <Input
              id="inv-accept-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={status === "submitting"}
              className="mt-1"
              placeholder="At least 8 characters"
            />
          </div>

          <div>
            <label htmlFor="inv-accept-confirm" className="text-sm font-medium">
              Confirm password
            </label>
            <Input
              id="inv-accept-confirm"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={status === "submitting"}
              className="mt-1"
              placeholder="Repeat password"
            />
          </div>

          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={status === "submitting"}>
            {status === "submitting" ? "Creating your account…" : "Accept invitation & join"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
