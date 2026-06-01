import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";

export function PmProgressOverview({ workspaceId }: { workspaceId?: string }) {
  const analyticsQuery = useQuery({
    queryKey: ["design-workflow-analytics", workspaceId],
    queryFn: () => api.designWorkflow.getAnalytics(workspaceId!),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  const stats = analyticsQuery.data?.stats;
  const charts = analyticsQuery.data?.charts;

  if (analyticsQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading workflow analytics…</p>;
  }

  if (!stats) {
    return (
      <p className="text-sm text-muted-foreground">
        Workflow analytics are available to project managers.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{stats.activeUsers}</p>
          <p className="text-sm text-muted-foreground">Active (7d)</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{stats.completionRate}%</p>
          <p className="text-sm text-muted-foreground">Report completion</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{stats.totalHoursWorked}h</p>
          <p className="text-sm text-muted-foreground">Hours logged</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{stats.overdueTasks}</p>
          <p className="text-sm text-muted-foreground">Overdue tasks</p>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Hours by teammate">
          <ul className="space-y-2">
            {(charts?.hoursByUser ?? []).map((row) => (
              <li key={row.label} className="flex justify-between text-sm">
                <span>{row.label}</span>
                <Badge variant="secondary">{row.value}h</Badge>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Updates by day">
          <ul className="space-y-2">
            {(charts?.entriesByDay ?? []).map((row) => (
              <li key={row.label} className="flex justify-between text-sm">
                <span>{row.label}</span>
                <Badge variant="outline">{row.value}</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
