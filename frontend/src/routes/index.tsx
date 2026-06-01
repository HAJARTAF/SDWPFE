import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Building2, Users, LayoutDashboard, Shield, Workflow, BarChart3 } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SDW — Smart Digital Workspace" },
      {
        name: "description",
        content:
          "Multi-tenant SaaS workspace adapted to your sector. Education, Design, Startup, or Custom — your dashboard, your way.",
      },
      { property: "og:title", content: "SDW — Smart Digital Workspace" },
      {
        property: "og:description",
        content: "One platform, five sector-specific workspaces. Built for modern teams.",
      },
    ],
  }),
  component: LandingPage,
});

const SECTORS = [
  { name: "Education", desc: "Cohorts, courses, student progress" },
  { name: "HR", desc: "Employees, leave, onboarding flows" },
  { name: "Startup / Tech", desc: "OKRs, product roadmap, runway" },
];

const WORKSPACES = [
  { name: "Department", desc: "Top-level hub, e.g. Computer Science" },
  { name: "Team", desc: "Cross-functional squad or project team" },
  { name: "Class", desc: "Teaching class with roster and timetable" },
  { name: "Grade", desc: "Year group with nested classes and groups" },
];

const FEATURES = [
  { icon: Building2, title: "Multi-tenant", desc: "Each company gets its own isolated workspace." },
  { icon: Shield, title: "RBAC", desc: "Role-based permissions enforced at the database layer." },
  {
    icon: LayoutDashboard,
    title: "Dynamic dashboards",
    desc: "Widgets and modules adapt to your sector.",
  },
  { icon: Users, title: "Invitations", desc: "Invite teammates by email, assign their role." },
  {
    icon: Workflow,
    title: "Kanban & CMS",
    desc: "Project management and document workflows in one place.",
  },
  { icon: BarChart3, title: "Analytics", desc: "Built-in metrics for every workspace." },
];

function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top nav */}
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            SDW<span className="text-muted-foreground"> · Smart Digital Workspace</span>
          </Link>
          <nav className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" asChild>
              <Link to="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link to="/signup">Create your workspace</Link>
            </Button>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-6 py-24 text-center">
        <h1 className="text-5xl font-bold tracking-tight md:text-6xl">
          One workspace,
          <br />
          shaped to your sector.
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          SDW is a multi-tenant SaaS platform where every company picks one of three sectors, then
          organizes work across four workspace types — department, team, class, and grade.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button size="lg" asChild>
            <Link to="/signup">Create your workspace</Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          <strong className="font-medium text-foreground">New company?</strong> Create your
          workspace, then sign in next time.{" "}
          <strong className="font-medium text-foreground">Returning?</strong> Sign in to open your
          workspace and invite your team.
        </p>
      </section>

      {/* Sectors & workspace types */}
      <section className="border-y border-border bg-muted/30 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight">
            Three sectors, four workspaces
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">
            Choose your sector at signup, then create the workspace structure that fits your org.
          </p>

          <div className="mt-12">
            <h3 className="text-center text-sm font-medium uppercase tracking-wide text-muted-foreground">
              Sectors
            </h3>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {SECTORS.map((s) => (
                <div
                  key={s.name}
                  className="rounded-lg border border-border bg-card p-6 transition-colors hover:border-primary/40"
                >
                  <h3 className="font-semibold">{s.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-12">
            <h3 className="text-center text-sm font-medium uppercase tracking-wide text-muted-foreground">
              Workspace types
            </h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {WORKSPACES.map((w) => (
                <div
                  key={w.name}
                  className="rounded-lg border border-border bg-card p-6 transition-colors hover:border-primary/40"
                >
                  <h3 className="font-semibold">{w.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{w.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-center text-3xl font-bold tracking-tight">Built like real SaaS</h2>
        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-lg border border-border p-6">
              <f.icon className="h-6 w-6 text-primary" />
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">
        SDW · Smart Digital Workspace
      </footer>
    </div>
  );
}
