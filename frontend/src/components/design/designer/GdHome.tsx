import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  Bell,
  CheckCircle2,
  Clock,
  GitBranch,
  Image,
  LayoutDashboard,
  Upload,
  ShieldCheck,
} from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import type { GraphicDesignerHub } from "@/lib/api";
import { WorkflowBadge } from "./designerUtils";
import { cn } from "@/lib/utils";

export function GdHome({
  hub,
  workspaceId,
  sector,
}: {
  hub: GraphicDesignerHub;
  workspaceId?: string;
  sector: string;
}) {
  const { stats, widgets } = hub;
  const search = (view: string) => ({ view, ws: workspaceId });

  const cards = [
    {
      label: "Assigned tasks",
      value: stats.assignedTasks,
      icon: CheckCircle2,
      view: "design-tasks",
    },
    {
      label: "Urgent deadlines",
      value: stats.urgentDeadlines,
      icon: Clock,
      view: "calendar",
      accent: stats.urgentDeadlines > 0,
    },
    {
      label: "Feedback",
      value: stats.pendingRevisions,
      icon: GitBranch,
      view: "feedback",
    },
    { label: "Approvals", value: stats.pendingApprovals, icon: ShieldCheck, view: "approvals" },
    { label: "Recent uploads", value: stats.recentUploads, icon: Upload, view: "upload-center" },
    {
      label: "Notifications",
      value: stats.unreadNotifications,
      icon: Bell,
      view: "notifications",
      accent: stats.unreadNotifications > 0,
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Graphic Designer
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Creative studio</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Your production workspace — tasks from Social Media, Marketing & Project Management sync
          here automatically.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <Link
            key={c.label}
            to="/dashboard/$sector"
            params={{ sector }}
            search={search(c.view)}
            className={cn(
              "rounded-xl border border-border bg-card p-4 transition-all hover:border-[var(--sector-primary)]/40 hover:shadow-md",
              c.accent && "border-amber-500/40",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {c.label}
              </span>
              <c.icon
                className={cn(
                  "h-4 w-4",
                  c.accent ? "text-amber-600" : "text-[var(--sector-primary)]",
                )}
              />
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{c.value}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Assigned tasks" subtitle="From SM, Marketing & PM">
          <ul className="space-y-2">
            {(widgets.assignedTasks.length ? widgets.assignedTasks : hub.tasks.slice(0, 5)).map(
              (t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">{t.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.projectName} · {t.platform || t.source}
                    </p>
                  </div>
                  <WorkflowBadge status={t.workflowStatus} />
                </li>
              ),
            )}
            {!hub.tasks.length && (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No tasks yet — creative requests will appear here.
              </p>
            )}
          </ul>
        </Panel>

        <Panel title="Upcoming deadlines" subtitle="Next 7 days">
          <ul className="space-y-2">
            {widgets.upcomingDeadlines.map((t) => (
              <li
                key={t.id}
                className="flex justify-between text-sm rounded-lg border border-border/60 px-3 py-2"
              >
                <span className="truncate font-medium">{t.title}</span>
                <span className="text-xs text-muted-foreground shrink-0">
                  {t.dueDate ? format(new Date(t.dueDate), "MMM d") : "—"}
                </span>
              </li>
            ))}
            {!widgets.upcomingDeadlines.length && (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No deadlines scheduled.
              </p>
            )}
          </ul>
        </Panel>

        <Panel title="Revision requests" subtitle="Needs your attention">
          <ul className="space-y-2">
            {widgets.revisionRequests.map((r) => (
              <li
                key={r.id}
                className="text-sm rounded-lg border border-orange-500/20 bg-orange-500/5 px-3 py-2"
              >
                <span className="font-medium">{r.title}</span>
                <span className="text-xs text-muted-foreground ml-2">({r.status})</span>
              </li>
            ))}
            {!widgets.revisionRequests.length && (
              <p className="text-sm text-muted-foreground py-4 text-center">All clear.</p>
            )}
          </ul>
        </Panel>

        <Panel title="Team activity" subtitle="Uploads & feedback">
          <ul className="space-y-2">
            {widgets.teamActivity.map((a, i) => (
              <li key={i} className="text-sm text-muted-foreground">
                <span className="text-foreground font-medium">{a.by ?? "Team"}</span> — {a.title}
              </li>
            ))}
            {!widgets.teamActivity.length && (
              <p className="text-sm text-muted-foreground py-4 text-center">No recent activity.</p>
            )}
          </ul>
        </Panel>
      </div>

      <Panel title="Recent uploads" subtitle="Latest creative files">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {widgets.recentUploads.map((u) => (
            <div key={u.id} className="rounded-lg border border-border bg-muted/20 p-3 flex gap-3">
              <div className="h-12 w-12 rounded-md bg-[var(--sector-primary)]/10 flex items-center justify-center shrink-0">
                <Image className="h-5 w-5 text-[var(--sector-primary)]" />
              </div>
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{u.title}</p>
                <p className="text-xs text-muted-foreground">
                  v{u.currentVersion} · {u.status}
                </p>
              </div>
            </div>
          ))}
          {!widgets.recentUploads.length && (
            <p className="text-sm text-muted-foreground col-span-full text-center py-6">
              Upload work from Upload Center.
            </p>
          )}
        </div>
      </Panel>
    </div>
  );
}
