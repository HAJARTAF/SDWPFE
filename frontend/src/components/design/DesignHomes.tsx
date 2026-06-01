import { Link } from "@tanstack/react-router";
import {
  Bell,
  Briefcase,
  Calendar,
  CheckCircle2,
  DollarSign,
  FolderKanban,
  Users,
} from "lucide-react";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useDesignAgency } from "@/modules/design/useDesignAgency";
import { DESIGN_PERSONA_LABELS, type DesignPersona } from "@/modules/design/designRoles";
import type { WorkspaceRole } from "@/lib/api";

function Hero({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-8">
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{ background: "linear-gradient(135deg, var(--sector-glow), transparent 55%)" }}
      />
      <div className="relative">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Design & Communication
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}

function StatGrid({
  items,
}: {
  items: Array<{ label: string; value: string; hint: string; icon: typeof Users }>;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((s) => {
        const Icon = s.icon;
        return (
          <div
            key={s.label}
            className="rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-md"
          >
            <Icon className="h-5 w-5 text-[var(--sector-primary)]" />
            <p className="mt-3 text-2xl font-semibold">{s.value}</p>
            <p className="text-sm font-medium">{s.label}</p>
            <p className="text-xs text-muted-foreground">{s.hint}</p>
          </div>
        );
      })}
    </div>
  );
}

type HomeProps = {
  workspaceId?: string;
  sector?: string;
  role: WorkspaceRole | "tenant-admin";
};

export function DesignAdminHome({ workspaceId, sector, role }: HomeProps) {
  const { hub, isLoading } = useDesignAgency(workspaceId, role);
  const { stats } = hub;
  if (isLoading) return <p className="animate-pulse text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <Hero
        title="Enterprise overview"
        subtitle="Full access to projects, teams, analytics, and every role dashboard."
      />
      <StatGrid
        items={[
          {
            label: "Active projects",
            value: String(stats.activeProjects),
            hint: "across agency",
            icon: FolderKanban,
          },
          { label: "Team", value: String(stats.teamSize), hint: "members", icon: Users },
          {
            label: "Revenue pipeline",
            value: `$${(stats.revenue / 1000).toFixed(0)}k`,
            hint: "booked",
            icon: DollarSign,
          },
          {
            label: "Pending approvals",
            value: String(stats.pendingApprovals),
            hint: "client review",
            icon: Bell,
          },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Workload" subtitle="Team output">
          <AnalyticsChart title="" subtitle="" data={hub.chartData} primaryLabel="Tasks" />
        </Panel>
        <Panel title="Quick access" subtitle="Enterprise modules">
          <div className="flex flex-wrap gap-2">
            {["projects", "teams", "analytics", "clients", "role-preview"].map((v) => (
              <Link
                key={v}
                to="/dashboard/$sector"
                params={{ sector: sector ?? "design" }}
                search={{ view: v, ws: workspaceId }}
                className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:border-[var(--sector-primary)]"
              >
                {v.replace("-", " ")}
              </Link>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function DesignPmHome({ workspaceId, sector, role }: HomeProps) {
  const { hub, isLoading } = useDesignAgency(workspaceId, role);
  if (isLoading) return <p className="animate-pulse text-sm text-muted-foreground">Loading…</p>;
  const { stats } = hub;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <Hero
        title="Project command center"
        subtitle="Organize workflow, deadlines, and team delivery."
      />
      <StatGrid
        items={[
          {
            label: "Pending tasks",
            value: String(stats.pendingTasks),
            hint: "to assign",
            icon: CheckCircle2,
          },
          {
            label: "Projects",
            value: String(stats.activeProjects),
            hint: "active",
            icon: FolderKanban,
          },
          {
            label: "Approvals",
            value: String(stats.pendingApprovals),
            hint: "client feedback",
            icon: Bell,
          },
          {
            label: "Deadlines",
            value: String(hub.events.length),
            hint: "next 14 days",
            icon: Calendar,
          },
        ]}
      />
      <Panel title="Project progress" subtitle="Status tracking">
        <ul className="space-y-2">
          {hub.projects.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2"
            >
              <span className="font-medium">{p.name}</span>
              <Badge variant="secondary">{p.progress ?? 0}%</Badge>
            </li>
          ))}
        </ul>
        <Link
          to="/dashboard/$sector"
          params={{ sector: sector ?? "design" }}
          search={{ view: "board", ws: workspaceId }}
          className="mt-3 inline-block text-sm text-[var(--sector-primary)]"
        >
          Open Kanban →
        </Link>
      </Panel>
    </div>
  );
}

export function DesignClientHome({ workspaceId, sector, role }: HomeProps) {
  const { hub, isLoading } = useDesignAgency(workspaceId, role);
  if (isLoading) return <p className="animate-pulse text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <Hero
        title="Your projects"
        subtitle="Track progress, review deliverables, and approve work."
      />
      <StatGrid
        items={[
          {
            label: "Projects",
            value: String(hub.projects.length),
            hint: "shared with you",
            icon: Briefcase,
          },
          {
            label: "Pending approvals",
            value: String(hub.stats.pendingApprovals),
            hint: "awaiting you",
            icon: Bell,
          },
          {
            label: "Deliverables",
            value: String(hub.assets.length),
            hint: "files",
            icon: FolderKanban,
          },
          {
            label: "Timeline",
            value: String(hub.events.length),
            hint: "milestones",
            icon: Calendar,
          },
        ]}
      />
      <Panel title="Project progress">
        {hub.projects.map((p) => (
          <div key={p.id} className="mb-3 rounded-lg border border-border p-3">
            <p className="font-medium">{p.name}</p>
            <div className="mt-2 h-2 rounded-full bg-muted">
              <div
                className="h-2 rounded-full bg-[var(--sector-primary)]"
                style={{ width: `${p.progress ?? 0}%` }}
              />
            </div>
          </div>
        ))}
        <Link
          to="/dashboard/$sector"
          params={{ sector: sector ?? "design" }}
          search={{ view: "deliverables", ws: workspaceId }}
          className="text-sm text-[var(--sector-primary)]"
        >
          View deliverables →
        </Link>
      </Panel>
    </div>
  );
}

export function DesignPersonaBadge({ persona }: { persona: DesignPersona }) {
  return (
    <Badge variant="secondary" className="text-[10px]">
      {DESIGN_PERSONA_LABELS[persona]}
    </Badge>
  );
}
