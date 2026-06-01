import { useMutation } from "@tanstack/react-query";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { api, type GraphicDesignerHub } from "@/lib/api";
import { format } from "date-fns";
import { toast } from "sonner";

export function GdNotifications({
  hub,
  workspaceId,
  isOffline,
  onRefresh,
}: {
  hub: GraphicDesignerHub;
  workspaceId?: string;
  isOffline: boolean;
  onRefresh: () => void;
}) {
  const markRead = useMutation({
    mutationFn: (ids?: string[]) => api.graphicDesigner.markNotificationsRead(workspaceId!, ids),
    onSuccess: () => {
      toast.success("Notifications updated");
      onRefresh();
    },
  });

  const unread = hub.notifications.filter((n) => !n.readAt);

  return (
    <div className="space-y-6 animate-in fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Notifications</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Tasks, revisions, approvals & deadline reminders.
          </p>
        </div>
        {unread.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            disabled={isOffline}
            onClick={() => markRead.mutate(unread.map((n) => n.id))}
          >
            <Check className="h-4 w-4 mr-1" /> Mark all read
          </Button>
        )}
      </div>

      <Panel title={`${unread.length} unread`} subtitle={`${hub.notifications.length} total`}>
        <ul className="divide-y divide-border">
          {hub.notifications.map((n) => (
            <li
              key={n.id}
              className={`py-4 flex gap-3 ${!n.readAt ? "bg-[var(--sector-primary)]/5 -mx-4 px-4 rounded-lg" : ""}`}
            >
              <Bell
                className={`h-5 w-5 shrink-0 ${!n.readAt ? "text-[var(--sector-primary)]" : "text-muted-foreground"}`}
              />
              <div className="flex-1 min-w-0">
                <p className="font-medium">{n.title}</p>
                <p className="text-sm text-muted-foreground mt-0.5">{n.body}</p>
                {(n as { createdAt?: string }).createdAt && (
                  <p className="text-xs text-muted-foreground mt-1">
                    {format(new Date((n as { createdAt?: string }).createdAt!), "MMM d, HH:mm")}
                  </p>
                )}
              </div>
              {!n.readAt && !isOffline && (
                <Button variant="ghost" size="sm" onClick={() => markRead.mutate([n.id])}>
                  Read
                </Button>
              )}
            </li>
          ))}
          {!hub.notifications.length && (
            <p className="text-sm text-muted-foreground text-center py-10">
              You&apos;re all caught up.
            </p>
          )}
        </ul>
      </Panel>
    </div>
  );
}
