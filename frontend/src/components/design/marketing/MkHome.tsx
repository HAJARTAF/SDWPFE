import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  DollarSign,
  FileText,
  Megaphone,
  MessageSquare,
  TrendingUp,
} from "lucide-react";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import type { MarketingHub } from "@/lib/api";
import { MkInsights } from "./MkInsights";
import { DataSourceBanner } from "./DataSourceBanner";
import { cn } from "@/lib/utils";

export function MkHome({
  hub,
  workspaceId,
  sector,
  isOffline,
  isLoading,
  isConnected,
  apiError,
  onRetry,
}: {
  hub: MarketingHub;
  workspaceId?: string;
  sector: string;
  isOffline?: boolean;
  isLoading?: boolean;
  isConnected?: boolean;
  apiError?: unknown;
  onRetry?: () => void;
}) {
  const { stats, widgets, campaigns, chartData } = hub;
  const search = (view: string) => ({ view, ws: workspaceId });

  const statCards = [
    { label: "Active campaigns", value: stats.activeCampaigns, icon: Megaphone, view: "campaigns" },
    {
      label: "Total budget",
      value: `$${stats.totalBudget.toLocaleString()}`,
      icon: DollarSign,
      view: "budget",
    },
    {
      label: "Budget used",
      value: `$${(stats.totalSpent ?? 0).toLocaleString()}`,
      icon: BarChart3,
      view: "budget",
    },
    {
      label: "Pending approvals",
      value: stats.pendingApprovals,
      icon: CheckCircle2,
      view: "approvals",
      accent: stats.pendingApprovals > 0,
    },
    {
      label: "Avg ROI",
      value: stats.avgRoi ? `${stats.avgRoi}x` : "—",
      icon: TrendingUp,
      view: "analytics",
    },
    { label: "Budget requests", value: stats.openBudgetRequests, icon: BarChart3, view: "budget" },
    { label: "Reports", value: stats.reportsCount, icon: FileText, view: "reports" },
    {
      label: "Content calendar",
      value: hub.posts?.length ?? 0,
      icon: Calendar,
      view: "content-calendar",
    },
    {
      label: "Alerts",
      value: stats.unreadNotifications,
      icon: MessageSquare,
      view: "notifications",
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Marketing Manager
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          Executive marketing dashboard
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
          Strategic command center for campaigns, budgets, launches, approvals, and cross-team
          coordination.
        </p>
      </div>

      <DataSourceBanner
        workspaceId={workspaceId}
        isOffline={Boolean(isOffline)}
        isLoading={isLoading}
        isConnected={isConnected}
        apiError={apiError}
        hub={hub}
        onRetry={onRetry}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((c) => (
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

      <Panel title="Smart insights" subtitle="Budget, campaign, and performance signals">
        <MkInsights hub={hub} workspaceId={workspaceId} sector={sector} compact />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Active campaigns" subtitle="Status overview" className="lg:col-span-2">
          {campaigns
            .filter((c) => c.status === "active")
            .slice(0, 5)
            .map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 border-b border-border/60 py-3 last:border-0 text-sm"
              >
                <div>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {(c as { campaignType?: string }).campaignType?.replace(/_/g, " ") ??
                      "campaign"}{" "}
                    · ${(c.totalBudget ?? c.budget ?? 0).toLocaleString()}
                  </p>
                </div>
                <Badge variant="outline" className="capitalize">
                  {c.status}
                </Badge>
              </div>
            ))}
          {!campaigns.length && (
            <p className="text-sm text-muted-foreground">
              No campaigns yet — create one in Campaign Center.
            </p>
          )}
        </Panel>

        <Panel title="Budget usage" subtitle={`${stats.budgetUsedPct}% allocated`}>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total budget</span>
              <span className="font-medium">${stats.totalBudget.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Allocated</span>
              <span className="font-medium">${stats.totalAllocated.toLocaleString()}</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-[var(--sector-primary)]"
                style={{ width: `${Math.min(100, stats.budgetUsedPct)}%` }}
              />
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Upcoming launches & deadlines">
          {(widgets.launches?.length
            ? widgets.launches
            : hub.events.filter((e) => e.eventType === "launch")
          )
            .slice(0, 4)
            .map((e) => (
              <div
                key={e.id}
                className="flex justify-between gap-2 border-b border-border/60 py-2 last:border-0 text-sm"
              >
                <span className="font-medium">{e.title}</span>
                <span className="text-muted-foreground shrink-0">
                  {format(new Date(e.startAt), "MMM d")}
                </span>
              </div>
            ))}
          {(widgets.upcomingDeadlines ?? []).slice(0, 3).map((c) => (
            <div
              key={c.id}
              className="flex justify-between gap-2 border-b border-border/60 py-2 last:border-0 text-sm"
            >
              <span>{c.name} — deadline</span>
              <span className="text-muted-foreground">
                {c.deadline ? format(new Date(c.deadline), "MMM d") : "—"}
              </span>
            </div>
          ))}
        </Panel>

        <Panel title="Pending approvals">
          {(widgets.pendingApprovals?.length
            ? widgets.pendingApprovals
            : hub.approvals.filter((a) => a.status === "pending")
          )
            .slice(0, 5)
            .map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 border-b border-border/60 py-2 last:border-0 text-sm"
              >
                <span className="font-medium truncate">{a.title}</span>
                <Badge variant="outline" className="capitalize shrink-0">
                  {a.subjectType}
                </Badge>
              </div>
            ))}
          {!hub.approvals.filter((a) => a.status === "pending").length && (
            <p className="text-sm text-muted-foreground">No pending approvals.</p>
          )}
        </Panel>
      </div>

      <Panel title="Campaign performance" subtitle="ROI & budget by campaign">
        <AnalyticsChart
          title=""
          subtitle=""
          data={chartData}
          primaryLabel="ROI"
          secondaryLabel="Budget"
        />
      </Panel>
    </div>
  );
}
