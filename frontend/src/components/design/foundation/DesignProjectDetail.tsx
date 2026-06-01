import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useDesignProjectDetail } from "@/modules/design/foundation/useDesignFoundation";
import { DesignEmpty, DesignError, DesignLoading } from "./DesignState";

export function DesignProjectDetail({
  workspaceId,
  projectId,
}: {
  workspaceId?: string;
  projectId?: string;
}) {
  const { data, isLoading, isError, error } = useDesignProjectDetail(workspaceId, projectId);

  if (!workspaceId || !projectId) {
    return <DesignEmpty title="Select a project" />;
  }
  if (isLoading) return <DesignLoading rows={6} />;
  if (isError) return <DesignError message={error?.message ?? "Failed to load project"} />;
  if (!data?.project) return <DesignEmpty title="Project not found" />;

  const { project, tasks, files, approvals, activity } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{project.title ?? project.name}</h1>
        <p className="text-sm text-muted-foreground">{project.description || "No description"}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge>{project.status}</Badge>
          <Badge variant="outline">{project.priority}</Badge>
          {project.deadline ? (
            <Badge variant="secondary">Due {new Date(project.deadline).toLocaleDateString()}</Badge>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel>
          <p className="text-xs text-muted-foreground">Completion</p>
          <p className="text-2xl font-semibold">{project.completionPercentage ?? project.progress ?? 0}%</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">Tasks</p>
          <p className="text-2xl font-semibold">{tasks.length}</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">Files</p>
          <p className="text-2xl font-semibold">{files.length}</p>
        </Panel>
      </div>

      <Panel>
        <h2 className="mb-2 text-sm font-medium">Recent activity</h2>
        {activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity logged yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {activity.slice(0, 10).map((a) => (
              <li key={a.id} className="flex justify-between gap-2 border-b border-border/40 pb-2">
                <span>{a.action}</span>
                <span className="text-muted-foreground shrink-0">
                  {a.createdAt ? new Date(a.createdAt).toLocaleString() : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel>
        <h2 className="mb-2 text-sm font-medium">Pending approvals ({approvals.length})</h2>
        {approvals.length === 0 ? (
          <p className="text-sm text-muted-foreground">None</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {approvals.slice(0, 5).map((a) => (
              <li key={a.id}>
                {a.title} — <span className="text-muted-foreground">{a.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
