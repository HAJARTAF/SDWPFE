import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { api, type StartupNotification } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";

export function StartupNotifications({ workspaceId }: { workspaceId: string }) {
  const [notifications, setNotifications] = useState<StartupNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.startup.listNotifications(workspaceId);
      setNotifications(res.notifications);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  async function markAllRead() {
    const unread = notifications.filter((n) => !n.readAt).map((n) => n.id);
    if (unread.length) await api.startup.markNotificationsRead(workspaceId, unread);
    load();
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="Sprint, deployment, and roadmap alerts."
      />
      {notifications.some((n) => !n.readAt) ? (
        <Button variant="outline" size="sm" onClick={markAllRead}>
          Mark all read
        </Button>
      ) : null}
      {notifications.length === 0 ? (
        <StartupEmpty message="No notifications." />
      ) : (
        <ul className="space-y-2">
          {notifications.map((n) => (
            <Panel key={n.id}>
              <div className="flex justify-between gap-2">
                <span className="font-medium">{n.title}</span>
                {!n.readAt ? (
                  <span className="text-[10px] uppercase text-primary">New</span>
                ) : null}
              </div>
              {n.body ? <p className="text-sm text-muted-foreground mt-1">{n.body}</p> : null}
              {n.createdAt ? (
                <p className="text-xs text-muted-foreground mt-2">
                  {format(new Date(n.createdAt), "MMM d, yyyy HH:mm")}
                </p>
              ) : null}
            </Panel>
          ))}
        </ul>
      )}
    </div>
  );
}
