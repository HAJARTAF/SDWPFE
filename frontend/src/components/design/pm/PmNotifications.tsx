import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { usePmHub } from "@/modules/design/usePmHub";
import { PmLoading, PmOfflineBanner, PmPage } from "./PmLayout";

export function PmNotifications({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, isOffline, refresh } = usePmHub(workspaceId);

  async function markAllRead() {
    if (!workspaceId) return;
    try {
      await api.designPm.markNotificationsRead(workspaceId);
      toast.success("Notifications marked read");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    }
  }

  if (isLoading) return <PmLoading />;

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Notifications</h1>
        {hub.notifications.length > 0 && !isOffline ? (
          <Button size="sm" variant="outline" onClick={() => void markAllRead()}>
            Mark all read
          </Button>
        ) : null}
      </div>
      <Panel title={`${hub.notifications.length} unread`}>
        {hub.notifications.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">You are all caught up.</p>
        ) : (
          <ul className="space-y-2">
            {hub.notifications.map((n) => (
              <li key={n.id} className="rounded-lg border px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">{n.title}</p>
                  <Badge variant="secondary">{n.type}</Badge>
                </div>
                {n.body ? <p className="mt-1 text-xs text-muted-foreground">{n.body}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </PmPage>
  );
}
