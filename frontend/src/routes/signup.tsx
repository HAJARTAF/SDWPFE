import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { ApiClientError, type Tenant } from "@/lib/api";

/**
 * Tenant bootstrap form.
 *
 * This is the ONLY public sign-up flow in the platform — it creates a brand new
 * company workspace and a first Admin user in one go. All other users join an
 * existing company via the invitation flow (`/accept-invite/$token`).
 */
export const Route = createFileRoute("/signup")({
  head: () => ({ meta: [{ title: "Create your workspace — SDW" }] }),
  component: SignupPage,
});

const SECTORS: Array<{ value: Tenant["sector"]; label: string; hint: string }> = [
  { value: "education", label: "Education", hint: "Classes, students, exams" },
  { value: "hr", label: "HR", hint: "Employees, hiring, policies" },
  { value: "startup", label: "Startup / Tech", hint: "OKRs, roadmap, growth" },
  { value: "custom", label: "Custom Workspace", hint: "Flexible projects, tasks, and team hub" },
];

function SignupPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    companyName: "",
    sector: "" as Tenant["sector"] | "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.sector) {
      setError("Please choose your sector.");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        companyName: form.companyName.trim(),
        sector: form.sector,
      });
      navigate({ to: "/app" });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.status === 0
            ? "Cannot reach the API. Start MongoDB, then run the backend (npm run dev in backend/) and restart the frontend dev server."
            : err.message
          : "Something went wrong. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-xl rounded-lg border border-border bg-card p-8 shadow-sm">
        <Link
          to="/"
          className="text-sm font-semibold tracking-tight text-muted-foreground hover:text-foreground"
        >
          ← SDW
        </Link>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Create your workspace</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Spin up a new company on SDW. You'll be the first Admin and can invite your team
          afterwards.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className="text-sm font-medium">
                Your name
              </label>
              <Input
                id="name"
                type="text"
                required
                autoComplete="name"
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                disabled={submitting}
                className="mt-1"
                placeholder="Sara Bensalem"
              />
            </div>
            <div>
              <label htmlFor="email" className="text-sm font-medium">
                Work email
              </label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
                disabled={submitting}
                className="mt-1"
                placeholder="you@company.com"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
            <Input
              id="password"
              type="password"
              required
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => update("password", e.target.value)}
              disabled={submitting}
              className="mt-1"
              placeholder="At least 8 characters"
              minLength={8}
            />
          </div>

          <div>
            <label htmlFor="companyName" className="text-sm font-medium">
              Company / organisation name
            </label>
            <Input
              id="companyName"
              type="text"
              required
              value={form.companyName}
              onChange={(e) => update("companyName", e.target.value)}
              disabled={submitting}
              className="mt-1"
              placeholder="Acme Engineering"
            />
          </div>

          <div>
            <label className="text-sm font-medium">Pick your sector</label>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SECTORS.map((s) => {
                const selected = form.sector === s.value;
                return (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => update("sector", s.value)}
                    disabled={submitting}
                    className={[
                      "flex flex-col items-start rounded-md border px-3 py-2 text-left transition-colors",
                      selected
                        ? "border-primary bg-primary/10 ring-1 ring-primary"
                        : "border-border hover:border-primary/40 hover:bg-accent",
                    ].join(" ")}
                  >
                    <span className="font-medium">{s.label}</span>
                    <span className="text-xs text-muted-foreground">{s.hint}</span>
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

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Creating workspace…" : "Create workspace"}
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
