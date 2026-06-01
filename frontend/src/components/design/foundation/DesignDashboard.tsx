import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useDesignProjects, useDesignWorkspaceAnalytics } from "@/modules/design/foundation/useDesignFoundation";
import { DesignEmpty, DesignError, DesignLoading } from "./DesignState";

export function DesignDashboard({ workspaceId }: { workspaceId?: string }) {
  const analytics = useDesignWorkspaceAnalytics(workspaceId);
  const projects = useDesignProjects(workspaceId);

  if (!workspaceId) {
    return <DesignEmpty title="Select a workspace" description="Open a design workspace to load data." />;
  }

  if (analytics.isLoading || projects.isLoading) return <DesignLoading rows={5} />;
  if (analytics.isError) {
    return <DesignError message={analytics.error?.message ?? "Failed to load analytics"} />;
  }

  const a = analytics.data?.analytics;
  const recent = projects.data?.projects?.slice(0, 5) ?? [];

  if (!a?.projectCount && !recent.length) {
    return (
      <DesignEmpty
        title="No design data yet"
        description="Create your first project to start tracking tasks, files, and approvals."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Design workspace</h1>
        <p className="text-sm text-muted-foreground">Live metrics from MongoDB — no demo data.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Panel>
          <p className="text-xs text-muted-foreground">Active projects</p>
          <p className="mt-1 text-2xl font-semibold">{a?.activeProjects ?? 0}</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">Open tasks</p>
          <p className="mt-1 text-2xl font-semibold">
            {(a?.totalTasks ?? 0) - (a?.tasksByStatus?.done ?? 0)}
          </p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">Pending approvals</p>
          <p className="mt-1 text-2xl font-semibold">{a?.pendingApprovals ?? 0}</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">Files stored</p>
          <p className="mt-1 text-2xl font-semibold">{a?.fileCount ?? 0}</p>
        </Panel>
      </div>

      <Panel>
        <h2 className="mb-3 text-sm font-medium">Recent projects</h2>
        {recent.length === 0 ? (
          <DesignEmpty title="No projects" />
        ) : (
          <ul className="divide-y divide-border/60">
            {recent.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                <div>
                  <p className="font-medium">{p.title ?? p.name}</p>
                  <p className="text-xs text-muted-foreground">{p.projectCode || p.id}</p>
                </div>
                <Badge variant="secondary">{p.status ?? "planning"}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
