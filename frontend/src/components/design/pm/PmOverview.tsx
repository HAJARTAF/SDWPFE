import { Link } from "@tanstack/react-router";
import {
  Bell,
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardList,
  FolderKanban,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { usePmHub } from "@/modules/design/usePmHub";
import { PmHero, PmLoading, PmOfflineBanner, PmPage, PmStatGrid } from "./PmLayout";

export function PmOverview({ workspaceId, sector }: { workspaceId?: string; sector: string }) {
  const { hub, isLoading, isOffline } = usePmHub(workspaceId);
  if (isLoading) return <PmLoading />;
  const { stats } = hub;

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <PmHero
        title="Project Manager dashboard"
        subtitle="End-to-end agency delivery — projects, team workflow, approvals, clients, and calendar from live workspace data."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { view: "projects", label: "Projects", icon: FolderKanban },
          { view: "team-activity", label: "Team activity", icon: Users },
          { view: "calendar-review", label: "Calendar", icon: Calendar },
          { view: "approval-center", label: "Approvals", icon: ShieldCheck },
          { view: "clients", label: "Clients", icon: Briefcase },
          { view: "workflow", label: "Workflow", icon: ClipboardList },
          { view: "discussions", label: "Discussions", icon: MessageSquare },
          { view: "notifications", label: "Notifications", icon: Bell },
          { view: "analytics", label: "Analytics", icon: CheckCircle2 },
        ].map(({ view, label, icon: Icon }) => (
          <Link
            key={view}
            to="/dashboard/$sector"
            params={{ sector }}
            search={{ view, ws: workspaceId }}
            className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm font-medium transition-colors hover:border-[var(--sector-primary)]"
          >
            <Icon className="h-4 w-4 shrink-0 text-[var(--sector-primary)]" />
            {label}
          </Link>
        ))}
      </div>
      <PmStatGrid
        items={[
          { label: "Active projects", value: String(stats.activeProjects), hint: "in delivery" },
          {
            label: "Open tasks",
            value: String(stats.totalTasks - stats.completedTasks),
            hint: "across projects",
          },
          { label: "Overdue", value: String(stats.overdueTasks), hint: "needs attention" },
          {
            label: "Pending approvals",
            value: String(stats.pendingApprovals),
            hint: "client & internal",
          },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Task velocity" subtitle="Completed tasks by weekday">
          <AnalyticsChart title="" subtitle="" data={hub.charts.taskVelocity} primaryLabel="Done" />
        </Panel>
        <Panel title="Team workload" subtitle="Open tasks per member">
          <AnalyticsChart title="" subtitle="" data={hub.charts.workload} primaryLabel="Open" />
        </Panel>
      </div>
      <Panel title="Active projects" subtitle="Progress from task completion">
        {hub.projects.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No projects yet. Create one from Projects to start your agency workflow.
          </p>
        ) : (
          <ul className="space-y-2">
            {hub.projects.slice(0, 8).map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2"
              >
                <div>
                  <span className="font-medium">{p.name}</span>
                  {p.projectCode ? (
                    <span className="ml-2 text-xs text-muted-foreground">{p.projectCode}</span>
                  ) : null}
                </div>
                <Badge variant="secondary">{p.progress ?? 0}%</Badge>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={{ view: "board", ws: workspaceId }}
            className="text-sm text-[var(--sector-primary)]"
          >
            Open Kanban →
          </Link>
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={{ view: "calendar-review", ws: workspaceId }}
            className="text-sm text-muted-foreground hover:text-[var(--sector-primary)]"
          >
            Calendar review
          </Link>
        </div>
      </Panel>
      <Panel title="Recent activity" subtitle="Latest project events">
        {hub.activities.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {hub.activities.slice(0, 10).map((a) => (
              <li
                key={a.id}
                className="flex justify-between gap-2 border-b border-border/40 py-2 last:border-0"
              >
                <span>{a.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {a.createdAt ? new Date(a.createdAt).toLocaleDateString() : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <div className="grid gap-4 sm:grid-cols-3 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <FolderKanban className="h-4 w-4" /> {stats.clientCount} clients
        </span>
        <span className="flex items-center gap-2">
          <Calendar className="h-4 w-4" /> {hub.events.length} upcoming events
        </span>
        <span className="flex items-center gap-2">
          <Bell className="h-4 w-4" /> {hub.notifications.length} unread
        </span>
      </div>
    </PmPage>
  );
}
