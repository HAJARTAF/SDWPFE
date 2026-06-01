import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { PmLoading, PmOfflineBanner, PmPage, PmStatGrid } from "./PmLayout";

export function PmAnalytics({ workspaceId }: { workspaceId?: string }) {
  const analyticsQuery = useQuery({
    queryKey: ["pm-analytics", workspaceId],
    queryFn: () => api.designPm.getAnalytics(workspaceId!),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  if (analyticsQuery.isLoading) return <PmLoading />;
  const data = analyticsQuery.data;
  const isOffline = analyticsQuery.isError;

  if (!data) {
    return (
      <PmPage>
        <PmOfflineBanner />
        <p className="text-sm text-muted-foreground">Analytics unavailable.</p>
      </PmPage>
    );
  }

  const { stats, metrics, charts } = data;

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <h1 className="text-2xl font-semibold">Analytics</h1>
      <PmStatGrid
        items={[
          {
            label: "Task completion",
            value: `${metrics.taskCompletionRate}%`,
            hint: "workspace-wide",
          },
          {
            label: "Delayed projects",
            value: String(stats.delayedProjects),
            hint: "past due date",
          },
          {
            label: "Approval rate",
            value: `${metrics.approvalTurnaroundPct}%`,
            hint: "revisions approved",
          },
          {
            label: "Budget approved",
            value: `$${stats.budgetTotal.toLocaleString()}`,
            hint: "approved total",
          },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Project status">
          <AnalyticsChart
            title=""
            subtitle=""
            data={charts.projectStatus}
            primaryLabel="Projects"
          />
        </Panel>
        <Panel title="Completion split">
          <AnalyticsChart
            title=""
            subtitle=""
            data={charts.completionRate ?? []}
            primaryLabel="Tasks"
          />
        </Panel>
        <Panel title="Task velocity">
          <AnalyticsChart title="" subtitle="" data={charts.taskVelocity} primaryLabel="Done" />
        </Panel>
        <Panel title="Revisions">
          <AnalyticsChart
            title=""
            subtitle=""
            data={charts.revisionsByStatus ?? []}
            primaryLabel="Count"
          />
        </Panel>
      </div>
    </PmPage>
  );
}
