import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { Bell, Calendar, CheckCircle2, FolderKanban } from "lucide-react";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";

export function CustomHome({
  workspaceId,
  sector,
  workspaceContext: _workspaceContext,
  previewRole: _previewRole,
}: {
  workspaceId?: string;
  sector: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const { hub, isLoading } = useCustomProductivity(workspaceId);
  const { stats, upcomingEvents, recentTasks, activities, chartData, notifications } = hub;
  const readOnly =
    _previewRole === "viewer" ||
    _previewRole === "student" ||
    _workspaceContext?.workspaceRole === "viewer" ||
    _workspaceContext?.workspaceRole === "student";

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading workspace…</p>;
  }

  const statCards = [
    {
      label: "Completed",
      value: String(stats.tasksCompleted),
      hint: `${stats.completionRate}% rate`,
      icon: CheckCircle2,
    },
    { label: "Due soon", value: String(stats.tasksDueSoon), hint: "next 7 days", icon: Calendar },
    { label: "Overdue", value: String(stats.tasksOverdue), hint: "needs attention", icon: Bell },
    { label: "Projects", value: String(stats.projectsCount), hint: "active", icon: FolderKanban },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-8">
        <div
          className="pointer-events-none absolute inset-0 opacity-50"
          style={{ background: "linear-gradient(135deg, var(--sector-glow), transparent 55%)" }}
        />
        <div className="relative">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Custom workspace
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Your productivity hub</h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            Projects, Kanban boards, tasks, and calendars — one flexible system for any team.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {[
              { view: "board", label: "Open Kanban" },
              { view: "tasks", label: "All tasks" },
              ...(!readOnly ? [{ view: "widgets", label: "Customize dashboard" }] : []),
            ].map((l) => (
              <Link
                key={l.view}
                to="/dashboard/$sector"
                params={{ sector }}
                search={{ view: l.view, ws: workspaceId }}
                className="rounded-lg border border-border/80 bg-background/80 px-4 py-2 text-sm font-medium transition-all hover:border-[var(--sector-primary)] hover:shadow-md"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((s) => {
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

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Productivity" subtitle="Tasks completed this week">
          <AnalyticsChart title="" subtitle="" data={chartData} primaryLabel="Done" />
        </Panel>

        <Panel title="Calendar preview" subtitle="Upcoming 7 days">
          {upcomingEvents.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No events scheduled</p>
          ) : (
            <ul className="space-y-2">
              {upcomingEvents.slice(0, 5).map((e) => (
                <li
                  key={e.id}
                  className="flex items-center gap-3 rounded-lg border border-border/60 px-3 py-2"
                >
                  <Calendar className="h-4 w-4 text-[var(--sector-primary)]" />
                  <div>
                    <p className="text-sm font-medium">{e.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(e.startAt), "EEE MMM d · h:mm a")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Recent activity" subtitle="Live updates" className="lg:col-span-2">
          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recent activity.</p>
          ) : (
            <ul className="space-y-2">
              {activities.map((a, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-sm"
                >
                  <span>{a.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(a.at), "MMM d")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Alerts" subtitle={`${stats.unreadNotifications} unread`}>
          {notifications.slice(0, 4).map((n) => (
            <div key={n.id} className="mb-2 rounded-lg border border-border/60 p-2 text-sm">
              <p className="font-medium">{n.title}</p>
              {n.body && <p className="text-xs text-muted-foreground">{n.body}</p>}
            </div>
          ))}
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={{ view: "notifications", ws: workspaceId }}
            className="text-xs font-medium text-[var(--sector-primary)]"
          >
            View all notifications →
          </Link>
        </Panel>
      </div>
    </div>
  );
}
