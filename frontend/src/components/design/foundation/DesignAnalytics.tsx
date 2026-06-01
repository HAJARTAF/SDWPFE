import { Panel } from "@/components/dashboard/widgets";
import { useDesignWorkspaceAnalytics } from "@/modules/design/foundation/useDesignFoundation";
import { DesignEmpty, DesignError, DesignLoading } from "./DesignState";

export function DesignAnalytics({ workspaceId }: { workspaceId?: string }) {
  const { data, isLoading, isError, error } = useDesignWorkspaceAnalytics(workspaceId);

  if (!workspaceId) return <DesignEmpty title="No workspace selected" />;
  if (isLoading) return <DesignLoading rows={4} />;
  if (isError) return <DesignError message={error?.message ?? "Failed to load analytics"} />;

  const a = data?.analytics;
  if (!a) return <DesignEmpty title="No analytics data" />;

  const statusEntries = Object.entries(a.tasksByStatus ?? {});

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Analytics</h1>
      <p className="text-sm text-muted-foreground">Aggregated from live workspace records.</p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Panel>
          <p className="text-xs text-muted-foreground">Projects</p>
          <p className="text-2xl font-semibold">{a.projectCount}</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">Total tasks</p>
          <p className="text-2xl font-semibold">{a.totalTasks}</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">Workflow hours (14d)</p>
          <p className="text-2xl font-semibold">{a.workedHoursLast14}</p>
        </Panel>
      </div>

      <Panel>
        <h2 className="mb-3 text-sm font-medium">Tasks by status</h2>
        {statusEntries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tasks yet.</p>
        ) : (
          <ul className="space-y-2">
            {statusEntries.map(([status, count]) => (
              <li key={status} className="flex items-center justify-between text-sm">
                <span className="capitalize">{status.replace(/_/g, " ")}</span>
                <span className="font-medium">{count}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
