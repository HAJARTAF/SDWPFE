import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  DollarSign,
  Megaphone,
  MessageSquare,
  Palette,
  Send,
  TrendingUp,
} from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import type { SocialMediaHub } from "@/lib/api";
import {
  WORKFLOW_STATUS_META,
  resolveWorkflowStatus,
} from "@/modules/design/social/socialConstants";
import { cn } from "@/lib/utils";

export function SmHome({
  hub,
  workspaceId,
  sector,
}: {
  hub: SocialMediaHub;
  workspaceId?: string;
  sector: string;
}) {
  const { stats, widgets } = hub;
  const search = (view: string) => ({ view, ws: workspaceId });

  const statCards = [
    { label: "Today scheduled", value: stats.todayScheduled, icon: Send, view: "scheduled-posts" },
    {
      label: "Pending approvals",
      value: stats.pendingApprovals,
      icon: CheckCircle2,
      view: "scheduled-posts",
    },
    {
      label: "Delayed content",
      value: stats.delayed,
      icon: AlertTriangle,
      view: "content-calendar",
      accent: stats.delayed > 0,
    },
    {
      label: "Open creative requests",
      value: stats.openCreativeRequests,
      icon: Palette,
      view: "creative-requests",
    },
    { label: "Active campaigns", value: stats.activeCampaigns, icon: Megaphone, view: "campaigns" },
    {
      label: "Unread alerts",
      value: stats.unreadNotifications,
      icon: MessageSquare,
      view: "notifications",
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Social Media Manager
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Content operations hub</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Plan, schedule, request creatives, and monitor campaigns — synchronized with designers and
          marketing.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {statCards.map((c) => (
          <Link
            key={c.label}
            to="/dashboard/$sector"
            params={{ sector }}
            search={search(c.view)}
            className={cn(
              "rounded-xl border border-border bg-card p-4 transition-all hover:border-[var(--sector-primary)]/40 hover:shadow-md",
              c.accent && "border-red-500/40",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {c.label}
              </span>
              <c.icon
                className={cn(
                  "h-4 w-4",
                  c.accent ? "text-red-600" : "text-[var(--sector-primary)]",
                )}
              />
            </div>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{c.value}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Today's scheduled content" subtitle="Publishing queue for today">
          {(widgets.todayPosts?.length
            ? widgets.todayPosts
            : hub.posts.filter((p) => {
                const d = new Date(p.scheduledAt);
                const t = new Date();
                return d.toDateString() === t.toDateString();
              })
          )
            .slice(0, 5)
            .map((p) => {
              const ws = resolveWorkflowStatus(p);
              const meta = WORKFLOW_STATUS_META[ws];
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 border-b border-border/60 py-2 last:border-0 text-sm"
                >
                  <span className="font-medium truncate">{p.title}</span>
                  <Badge variant="outline" className={cn("shrink-0 capitalize", meta.color)}>
                    {meta.label}
                  </Badge>
                </div>
              );
            })}
          {!widgets.todayPosts?.length && !hub.posts.length && (
            <p className="text-sm text-muted-foreground">Nothing scheduled for today.</p>
          )}
        </Panel>

        <Panel title="Pending design requests" subtitle="Synced to graphic designer tasks">
          {(widgets.pendingDesignRequests?.length
            ? widgets.pendingDesignRequests
            : hub.creativeRequests
          )
            .slice(0, 5)
            .map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 border-b border-border/60 py-2 text-sm"
              >
                <span className="truncate font-medium">{r.title}</span>
                <Badge variant="secondary" className="capitalize">
                  {r.status?.replace("_", " ")}
                </Badge>
              </div>
            ))}
          {!hub.creativeRequests.length && (
            <p className="text-sm text-muted-foreground">No open requests.</p>
          )}
        </Panel>

        <Panel title="Social media budget" subtitle="Allocated by Marketing — operational spend">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-2xl font-semibold">
                $
                {(
                  stats.socialMediaRemaining ?? stats.adBudgetTotal - stats.adSpent
                ).toLocaleString()}
              </p>
              <p className="text-xs text-muted-foreground">
                remaining of ${(stats.socialMediaAllocated ?? stats.adBudgetTotal).toLocaleString()}{" "}
                allocated
              </p>
            </div>
            <DollarSign className="h-8 w-8 text-[var(--sector-primary)] opacity-70" />
          </div>
          <div className="mt-3 h-2 rounded-full bg-muted">
            <div
              className="h-2 rounded-full bg-[var(--sector-primary)]"
              style={{
                width: `${
                  (stats.socialMediaAllocated ?? stats.adBudgetTotal)
                    ? Math.min(
                        100,
                        (stats.adSpent / (stats.socialMediaAllocated ?? stats.adBudgetTotal)) * 100,
                      )
                    : 0
                }%`,
              }}
            />
          </div>
        </Panel>

        <Panel title="Engagement overview" subtitle="Workspace content performance">
          <p className="text-2xl font-semibold flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-[var(--sector-primary)]" />
            {stats.totalEngagement.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Total engagement across scheduled content
          </p>
        </Panel>
      </div>

      <Panel title="Recent team activity" subtitle="Posts, campaigns, and creative workflow">
        <ul className="space-y-2">
          {(widgets.recentActivity?.length ? widgets.recentActivity : []).map((a, i) => (
            <li key={i} className="flex justify-between text-sm">
              <span className="capitalize text-muted-foreground">{a.type}</span>
              <span className="font-medium">{a.title}</span>
              <span className="text-muted-foreground">{format(new Date(a.at), "MMM d")}</span>
            </li>
          ))}
          {!widgets.recentActivity?.length && (
            <p className="text-sm text-muted-foreground">
              Activity will appear as you schedule content.
            </p>
          )}
        </ul>
      </Panel>

      <div className="flex flex-wrap gap-2">
        <Link
          to="/dashboard/$sector"
          params={{ sector }}
          search={search("content-calendar")}
          className="text-sm font-medium text-[var(--sector-primary)]"
        >
          Open content calendar →
        </Link>
        <Link
          to="/dashboard/$sector"
          params={{ sector }}
          search={search("creative-requests")}
          className="text-sm font-medium text-[var(--sector-primary)]"
        >
          Request creative →
        </Link>
      </div>
    </div>
  );
}
