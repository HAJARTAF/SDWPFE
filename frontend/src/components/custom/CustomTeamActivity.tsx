import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { api } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";

export function CustomTeamActivity({
  workspaceId,
  workspaceContext: _workspaceContext,
  previewRole: _previewRole,
}: {
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const activityQuery = useQuery({
    queryKey: ["custom-activity", workspaceId],
    queryFn: () => api.customProductivity.listActivity(workspaceId!, 80),
    enabled: Boolean(workspaceId),
  });

  const activities = activityQuery.data?.activities ?? [];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Team activity</h1>
        <p className="text-sm text-muted-foreground">
          Live feed of uploads, logs, tasks, and comments across the workspace.
        </p>
      </div>

      <Panel title="Activity stream" subtitle={`${activities.length} events`}>
        {activities.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <ul className="space-y-2">
            {activities.map((a) => (
              <li
                key={a.id}
                className="flex gap-3 rounded-lg border border-border/60 px-3 py-2 text-sm"
              >
                <div className="min-w-0 flex-1">
                  {a.actorName ? (
                    <p className="text-xs font-medium text-primary">{a.actorName}</p>
                  ) : null}
                  <p className="font-medium">{a.title}</p>
                  {a.body ? <p className="text-xs text-muted-foreground">{a.body}</p> : null}
                  <p className="mt-1 text-xs text-muted-foreground capitalize">
                    {a.type.replace(/_/g, " ")}
                  </p>
                </div>
                {a.createdAt ? (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatDistanceToNow(new Date(a.createdAt), { addSuffix: true })}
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
