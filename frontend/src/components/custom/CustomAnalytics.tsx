import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";

export function CustomAnalytics({
  workspaceId,
  workspaceContext: _workspaceContext,
  previewRole: _previewRole,
}: {
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const { hub, isLoading } = useCustomProductivity(workspaceId);
  const { stats, chartData, activities, analytics } = hub;

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading analytics…</p>;
  }

  const statCards = [
    {
      label: "Completed",
      value: String(analytics?.tasksCompleted ?? stats.tasksCompleted),
      hint: "tasks done",
    },
    {
      label: "Overdue",
      value: String(analytics?.tasksOverdue ?? stats.tasksOverdue),
      hint: "needs action",
    },
    {
      label: "Active members",
      value: String(analytics?.activeMembers ?? stats.membersCount),
      hint: "logged this week",
    },
    {
      label: "Pending approvals",
      value: String(analytics?.pendingApprovals ?? 0),
      hint: "awaiting review",
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
        <p className="text-sm text-muted-foreground">Productivity, workload, and team activity</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-card p-5">
            <p className="text-2xl font-semibold">{s.value}</p>
            <p className="text-sm font-medium">{s.label}</p>
            <p className="text-xs text-muted-foreground">{s.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Daily activity" subtitle="Logs per day (last 7 days)">
          <AnalyticsChart title="" subtitle="" data={chartData} primaryLabel="Logs" />
        </Panel>
        <Panel title="Team activity" subtitle="Recent updates">
          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
          ) : (
            <ul className="space-y-2">
              {activities.map((a, i) => (
                <li key={i} className="rounded-lg bg-muted/40 px-3 py-2 text-sm">
                  {a.actorName ? (
                    <span className="block text-xs font-medium text-primary">{a.actorName}</span>
                  ) : null}
                  {a.title}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
