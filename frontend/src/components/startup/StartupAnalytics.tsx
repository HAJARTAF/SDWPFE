import { useCallback, useEffect, useState } from "react";
import { api, type StartupAnalytics as StartupAnalyticsData } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import {
  StartupPageHeader,
  StartupEmpty,
  StartupLoading,
  StartupStatCard,
} from "@/modules/startup/startupShared";

export function StartupAnalyticsView({ workspaceId }: { workspaceId: string }) {
  const [analytics, setAnalytics] = useState<StartupAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.startup.getAnalytics(workspaceId);
      setAnalytics(res.analytics);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <StartupLoading />;
  if (!analytics) return <StartupEmpty message="Unable to load analytics." />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Insights"
        title="Analytics"
        description="Computed from sprints, tasks, bugs, deployments, and KPIs."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StartupStatCard label="Avg sprint velocity" value={analytics.velocityAvg.toFixed(1)} />
        <StartupStatCard label="Deploy success %" value={analytics.deploymentSuccessRate} />
        <StartupStatCard
          label="Avg completion %"
          value={Math.round(analytics.projectCompletionAvg)}
        />
        <StartupStatCard label="Successful releases" value={analytics.releaseCount} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Tasks by status">
          {Object.keys(analytics.tasksByStatus).length === 0 ? (
            <p className="text-sm text-muted-foreground">No task data.</p>
          ) : (
            <ul className="text-sm space-y-1">
              {Object.entries(analytics.tasksByStatus).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span>{k}</span>
                  <span>{v}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Bugs by severity">
          {Object.keys(analytics.bugsBySeverity).length === 0 ? (
            <p className="text-sm text-muted-foreground">No bug data.</p>
          ) : (
            <ul className="text-sm space-y-1">
              {Object.entries(analytics.bugsBySeverity).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span>{k}</span>
                  <span>{v}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
