import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { api, ApiClientError } from "@/lib/api";
import { resolveWorkspaceEntry } from "@/lib/workspaceNav";

/**
 * Accepts an optional `?next=/some/path` so deep-links bounced through the
 * `RequireAuth` guard return the user to where they wanted to go.
 */
const loginSearchSchema = z.object({
  next: z.string().optional(),
});

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Sign in — SDW" }] }),
  validateSearch: loginSearchSchema,
  component: LoginPage,
});

function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { next } = Route.useSearch();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      if (next) {
        navigate({ to: next });
        return;
      }
      const me = await api.auth.me();
      let workspaces: Awaited<ReturnType<typeof api.users.me.workspaces>>["workspaces"] = [];
      try {
        ({ workspaces } = await api.users.me.workspaces());
      } catch {
        /* Still sign in — workspace list is optional for redirect */
      }
      if (me.tenant) {
        navigate(resolveWorkspaceEntry(me.tenant, workspaces, me.user));
      } else {
        navigate({ to: "/app" });
      }
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.status === 0
            ? "Cannot reach the API. Start MongoDB, then run the backend (npm run dev in backend/) and restart the frontend dev server."
            : err.status === 401
              ? "Invalid email or password."
              : err.status >= 500
                ? "Server error — make sure MongoDB is running and the backend is started (npm run dev in backend/)."
                : err.message
          : "Something went wrong. Try again.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 shadow-sm">
        <Link
          to="/"
          className="text-sm font-semibold tracking-tight text-muted-foreground hover:text-foreground"
        >
          ← SDW
        </Link>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Welcome back. Enter your account credentials.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="text-sm font-medium">
              Email
            </label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              className="mt-1"
              placeholder="you@company.com"
            />
          </div>

          <div>
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              className="mt-1"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <div className="mt-6 space-y-2 text-center text-sm text-muted-foreground">
          <p>
            New company?{" "}
            <Link
              to="/signup"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Create your workspace
            </Link>
          </p>
          <p className="text-xs">
            Invited to join an existing workspace? Use the link from your invitation email.
          </p>
        </div>
      </div>
    </div>
  );
}
