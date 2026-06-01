import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowRight } from "lucide-react";
import { SECTOR_LIST } from "@/modules/sectors/registry";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/sectors")({
  head: () => ({
    meta: [
      { title: "Choose your sector — SDW" },
      { name: "description", content: "Pick a sector to see your workspace adapt." },
    ],
  }),
  component: SectorsPage,
});

function SectorsPage() {
  const { user, tenant, loading } = useAuth();
  const navigate = useNavigate();

  /* Tenant accounts are locked to one sector — they can't browse others here */
  useEffect(() => {
    if (loading) return;
    if (user && tenant) {
      navigate({ to: "/app", replace: true });
    }
  }, [loading, user, tenant, navigate]);

  if (user && tenant) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Redirecting…</p>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            SDW
          </Link>
          <span className="text-sm text-muted-foreground">Step · pick your sector</span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16">
        <div className="text-center">
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl">What does your team do?</h1>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            Each sector gets a different sidebar, widgets, and modules. Your company&apos;s sector
            is set when the workspace is created.
          </p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {SECTOR_LIST.map((s) => {
            const Icon = s.icon;
            return (
              <Link
                key={s.id}
                to="/dashboard/$sector"
                params={{ sector: s.id }}
                className="group relative overflow-hidden rounded-xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:shadow-md"
                style={{
                  ["--sector-primary" as string]: s.theme.primary,
                  ["--sector-glow" as string]: s.theme.glow,
                }}
              >
                <div
                  className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-0 transition-opacity group-hover:opacity-100"
                  style={{ background: "var(--sector-glow)" }}
                />
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-lg"
                  style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold">{s.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.tagline}</p>
                <div
                  className="mt-4 inline-flex items-center gap-1 text-sm font-medium"
                  style={{ color: "var(--sector-primary)" }}
                >
                  Open dashboard
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
