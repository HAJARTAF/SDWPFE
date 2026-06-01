import { usePmHub } from "@/modules/design/usePmHub";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { PmKanban } from "./PmKanban";
import { PmLoading, PmOfflineBanner, PmPage } from "./PmLayout";
import type { WorkspaceRole } from "@/lib/api";

export function PmTasks({
  workspaceId,
  projectId,
  role,
}: {
  workspaceId?: string;
  projectId?: string;
  role: WorkspaceRole | "tenant-admin";
}) {
  const { hub, isLoading, isOffline } = usePmHub(workspaceId);
  if (isLoading) return <PmLoading />;

  const open = hub.tasks.filter((t) => t.status !== "done");

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <div>
        <h1 className="text-2xl font-semibold">Tasks</h1>
        <p className="text-sm text-muted-foreground">
          {open.length} open tasks across {hub.projects.length} projects.
        </p>
      </div>
      <Panel title="Open tasks" subtitle="Sorted by priority">
        {open.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">All tasks completed.</p>
        ) : (
          <ul className="space-y-2">
            {open.slice(0, 20).map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
              >
                <span className="font-medium">{t.title}</span>
                <Badge variant="outline">{t.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <PmKanban workspaceId={workspaceId} projectId={projectId} role={role} />
    </PmPage>
  );
}
