import { useState } from "react";
import { format } from "date-fns";
import { ChevronRight } from "lucide-react";
import { api, type HrNotification } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { HrPageHeader, HrEmpty } from "@/modules/hr/hrShared";
import { cn } from "@/lib/utils";
import { HrNotificationDetailSheet } from "./HrNotificationDetailSheet";

export function HrNotificationsPanel({
  workspaceId,
  initial,
}: {
  workspaceId: string;
  initial: HrNotification[];
}) {
  const [items, setItems] = useState(initial);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  async function markRead() {
    await api.hr.markNotificationsRead(
      workspaceId,
      items.filter((n) => !n.readAt).map((n) => n.id),
    );
    const { notifications } = await api.hr.listNotifications(workspaceId);
    setItems(notifications);
  }

  async function openNotification(notification: HrNotification) {
    setSelectedId(notification.id);
    setSheetOpen(true);
    if (!notification.readAt) {
      await api.hr.markNotificationsRead(workspaceId, [notification.id]);
      const { notifications } = await api.hr.listNotifications(workspaceId);
      setItems(notifications);
    }
  }

  return (
    <div className="space-y-6">
      <HrPageHeader title="Notifications" />
      {items.length > 0 ? (
        <Button variant="outline" size="sm" onClick={markRead}>
          Mark all read
        </Button>
      ) : null}
      <Panel title="Inbox">
        {items.length === 0 ? (
          <HrEmpty message="No notifications." />
        ) : (
          <ul className="space-y-2 text-sm">
            {items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => openNotification(n)}
                  className={cn(
                    "w-full cursor-pointer rounded-lg border border-border p-3 text-left transition-colors hover:bg-muted/50",
                    !n.readAt && "border-[var(--sector-primary)]/30 bg-[var(--sector-primary)]/5",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{n.title}</p>
                      {n.body ? (
                        <p className="mt-1 text-muted-foreground line-clamp-2">{n.body}</p>
                      ) : null}
                      {n.createdAt ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {format(new Date(n.createdAt), "MMM d, yyyy · h:mm a")}
                        </p>
                      ) : null}
                    </div>
                    <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  </div>
                  <p className="mt-2 text-xs font-medium text-primary">View details</p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <HrNotificationDetailSheet
        workspaceId={workspaceId}
        notificationId={selectedId}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
      />
    </div>
  );
}
