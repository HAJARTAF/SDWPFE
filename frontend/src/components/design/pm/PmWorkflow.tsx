import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { usePmHub } from "@/modules/design/usePmHub";
import { PmLoading, PmOfflineBanner, PmPage } from "./PmLayout";

export function PmWorkflow({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading: hubLoading, isOffline: hubOffline } = usePmHub(workspaceId);
  const workflowQuery = useQuery({
    queryKey: ["pm-workflow", workspaceId],
    queryFn: () => api.designPm.getWorkflow(workspaceId!),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  if (hubLoading || workflowQuery.isLoading) return <PmLoading />;
  const wf = workflowQuery.data;
  const isOffline = hubOffline || workflowQuery.isError;

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <div>
        <h1 className="text-2xl font-semibold">Team workflow</h1>
        <p className="text-sm text-muted-foreground">
          Activity feed, blocked work, and overdue tasks from MongoDB.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">
            {wf?.overdueTasks.length ?? hub.stats.overdueTasks}
          </p>
          <p className="text-sm text-muted-foreground">Overdue tasks</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">
            {wf?.blockedTasks.length ?? hub.stats.blockedTasks}
          </p>
          <p className="text-sm text-muted-foreground">Blocked</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{wf?.activities.length ?? 0}</p>
          <p className="text-sm text-muted-foreground">Recent events</p>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Activity feed">
          {(wf?.activities ?? hub.activities).length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {(wf?.activities ?? hub.activities).map((a) => (
                <li key={a.id} className="flex justify-between border-b border-border/40 py-2">
                  <span>{a.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {a.createdAt ? new Date(a.createdAt).toLocaleString() : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Workload">
          <ul className="space-y-2">
            {hub.workload.map((w) => (
              <li
                key={w.userId}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
              >
                <span>{w.name}</span>
                <div className="flex gap-2">
                  <Badge variant="secondary">{w.open} open</Badge>
                  {w.overdue > 0 ? <Badge variant="destructive">{w.overdue} late</Badge> : null}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel title="Blocked tasks">
        {(wf?.blockedTasks ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No blocked tasks.</p>
        ) : (
          <ul className="space-y-2">
            {wf!.blockedTasks.map((t) => (
              <li key={t.id} className="rounded-lg border px-3 py-2 text-sm font-medium">
                {t.title}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </PmPage>
  );
}
