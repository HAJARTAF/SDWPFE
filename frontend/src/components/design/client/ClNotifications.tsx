import { useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { Bell } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { api, type DesignClientHub } from "@/lib/api";
import { toast } from "sonner";

export function ClNotifications({
  hub,
  workspaceId,
  isOffline,
  onRefresh,
}: {
  hub: DesignClientHub;
  workspaceId?: string;
  isOffline: boolean;
  onRefresh: () => void;
}) {
  const markRead = useMutation({
    mutationFn: (ids?: string[]) => api.designClient.markNotificationsRead(workspaceId!, ids),
    onSuccess: () => {
      toast.success("Notifications updated");
      onRefresh();
    },
  });

  const unread = hub.notifications.filter((n) => !n.read);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            New tasks, corrections, approvals, and comments on your projects.
          </p>
        </div>
        {unread.length > 0 && workspaceId && (
          <Button
            size="sm"
            variant="outline"
            disabled={isOffline || markRead.isPending}
            onClick={() => markRead.mutate(unread.map((n) => n.id))}
          >
            Mark all read
          </Button>
        )}
      </div>

      <Panel title="Inbox">
        {hub.notifications.length === 0 ? (
          <p className="text-sm text-muted-foreground">No notifications yet.</p>
        ) : (
          <ul className="space-y-2">
            {hub.notifications.map((n) => (
              <li
                key={n.id}
                className={`rounded-lg border px-3 py-3 ${!n.read ? "border-[var(--sector-primary)]/40 bg-primary/5" : ""}`}
              >
                <div className="flex items-start gap-2">
                  <Bell className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm">{n.title}</p>
                    {n.body && (
                      <p className="text-sm text-muted-foreground mt-0.5">{n.body}</p>
                    )}
                    {n.createdAt && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {format(new Date(n.createdAt), "MMM d, yyyy · HH:mm")}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
