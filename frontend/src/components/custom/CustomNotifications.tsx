import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import { cn } from "@/lib/utils";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";

export function CustomNotifications({
  workspaceId,
  workspaceContext: _workspaceContext,
  previewRole: _previewRole,
}: {
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const { hub, isOffline } = useCustomProductivity(workspaceId);
  const queryClient = useQueryClient();

  const notifQuery = useQuery({
    queryKey: ["custom-notifications", workspaceId],
    queryFn: () => api.customProductivity.listNotifications(workspaceId!),
    enabled: Boolean(workspaceId && !isOffline),
    retry: false,
  });

  const notifications = isOffline
    ? hub.notifications
    : (notifQuery.data?.notifications ?? hub.notifications);

  const unread = isOffline ? hub.stats.unreadNotifications : (notifQuery.data?.unreadCount ?? 0);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Assignments, deadlines, mentions, messages, and updates
          </p>
        </div>
        {!isOffline && workspaceId && unread > 0 ? (
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await api.customProductivity.markAllNotificationsRead(workspaceId);
              void notifQuery.refetch();
              void queryClient.invalidateQueries({
                queryKey: ["custom-productivity-hub", workspaceId],
              });
            }}
          >
            <CheckCheck className="mr-2 h-4 w-4" /> Mark all read
          </Button>
        ) : null}
      </div>

      <Panel title={`${unread} unread`} subtitle={`${notifications.length} total`}>
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-muted-foreground">
            <Bell className="h-8 w-8 opacity-40" />
            <p className="mt-2 text-sm">You&apos;re all caught up</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {notifications.map((n) => (
              <li
                key={n.id}
                className={cn(
                  "rounded-lg border px-3 py-2",
                  !n.read
                    ? "border-[var(--sector-primary)]/30 bg-[var(--sector-glow)]"
                    : "border-border/60",
                )}
              >
                <p className="text-sm font-medium">{n.title}</p>
                {n.body ? <p className="text-xs text-muted-foreground">{n.body}</p> : null}
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {format(new Date(n.createdAt), "MMM d · h:mm a")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
