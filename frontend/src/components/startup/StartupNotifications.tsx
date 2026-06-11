import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { Link } from "@tanstack/react-router";
import { api, type StartupNotification } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { StartupPageHeader, StartupEmpty, StartupLoading } from "@/modules/startup/startupShared";
import { startupNotificationSearch } from "@/modules/startup/notificationLinks";
import { cn } from "@/lib/utils";

export function StartupNotifications({
  workspaceId,
  sector = "startup",
}: {
  workspaceId: string;
  sector?: string;
}) {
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

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    await api.startup.markNotificationsRead(workspaceId, ids);
    await load();
  }

  async function markAllRead() {
    const unread = notifications.filter((n) => !n.readAt).map((n) => n.id);
    await markRead(unread);
  }

  if (loading) return <StartupLoading />;

  return (
    <div className="space-y-6">
      <StartupPageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="Sprint assignments, deployments, and roadmap alerts."
      />
      {notifications.some((n) => !n.readAt) ? (
        <Button variant="outline" size="sm" onClick={() => void markAllRead()}>
          Mark all read
        </Button>
      ) : null}
      {notifications.length === 0 ? (
        <StartupEmpty message="No notifications." />
      ) : (
        <ul className="space-y-2">
          {notifications.map((n) => {
            const taskSearch = startupNotificationSearch(n, workspaceId);
            const panel = (
              <Panel
                className={cn(!n.readAt && "border-[var(--sector-primary)]/30 bg-muted/30")}
              >
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{n.title}</span>
                  {!n.readAt ? (
                    <span className="text-[10px] uppercase text-primary">New</span>
                  ) : null}
                </div>
                {n.body ? (
                  <p className="mt-2 text-sm text-muted-foreground whitespace-pre-wrap">{n.body}</p>
                ) : null}
                {n.createdAt ? (
                  <p className="text-xs text-muted-foreground mt-2">
                    {format(new Date(n.createdAt), "MMM d, yyyy HH:mm")}
                  </p>
                ) : null}
                {taskSearch ? (
                  <p className="mt-2 text-xs text-primary">Open tasks →</p>
                ) : null}
              </Panel>
            );

            if (!taskSearch) {
              return <li key={n.id}>{panel}</li>;
            }

            return (
              <li key={n.id}>
                <Link
                  to="/dashboard/$sector"
                  params={{ sector }}
                  search={taskSearch}
                  className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => !n.readAt && void markRead([n.id])}
                >
                  {panel}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
