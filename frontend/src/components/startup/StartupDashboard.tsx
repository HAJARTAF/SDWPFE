import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import type { StartupHub } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { StartupPageHeader, StartupStatCard } from "@/modules/startup/startupShared";

export function StartupDashboard({
  hub,
  workspaceId,
  sector,
}: {
  hub: StartupHub;
  workspaceId: string;
  sector: string;
}) {
  const search = (view: string, projectId?: string) => ({
    view,
    ws: workspaceId,
    ...(projectId ? { projectId } : {}),
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <StartupPageHeader
        eyebrow="Startup / Tech"
        title="Company overview"
        description="Live health, delivery, and growth metrics from your workspace data."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StartupStatCard label="Active projects" value={hub.stats.projectCount} />
        <StartupStatCard label="Open tasks" value={hub.tasksDue.length} />
        <StartupStatCard
          label="Open bugs"
          value={hub.stats.openBugCount}
          accent={hub.stats.criticalBugs > 0}
        />
        <StartupStatCard label="Critical bugs" value={hub.stats.criticalBugs} accent />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Open tasks">
          {hub.tasksDue.length === 0 ? (
            <p className="text-sm text-muted-foreground">No open tasks.</p>
          ) : (
            <ul className="space-y-2">
              {hub.tasksDue.slice(0, 8).map((t) => (
                <li key={t.id} className="flex justify-between gap-2 text-sm">
                  <Link
                    to="/dashboard/$sector"
                    params={{ sector }}
                    search={search("tasks", t.projectId)}
                    className="font-medium text-primary underline-offset-2 hover:underline"
                  >
                    {t.title}
                  </Link>
                  <span className="text-muted-foreground shrink-0 capitalize">
                    {t.status.replace(/_/g, " ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={search("tasks")}
            className="mt-3 inline-block text-xs text-primary underline"
          >
            Open task board
          </Link>
        </Panel>
        <Panel title="Recent deployments">
          {hub.recentDeployments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No deployments yet.</p>
          ) : (
            <ul className="space-y-2">
              {hub.recentDeployments.slice(0, 5).map((d) => (
                <li key={d.id} className="flex justify-between text-sm">
                  <span>{d.deploymentVersion}</span>
                  <span className="text-muted-foreground">{d.deploymentStatus}</span>
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={search("deployments")}
            className="mt-3 inline-block text-xs text-primary underline"
          >
            View all deployments
          </Link>
        </Panel>
      </div>

      <Panel title="Recent activity">
        {hub.activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
        ) : (
          <ul className="space-y-2">
            {hub.activity.slice(0, 8).map((a) => (
              <li key={a.id} className="text-sm">
                <span className="font-medium">{a.title}</span>
                {a.createdAt ? (
                  <span className="ml-2 text-xs text-muted-foreground">
                    {format(new Date(a.createdAt), "MMM d, HH:mm")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
