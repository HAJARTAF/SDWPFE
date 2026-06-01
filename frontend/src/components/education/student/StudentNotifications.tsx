import { formatDistanceToNow } from "date-fns";
import { Link } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";
import { cn } from "@/lib/utils";

export function StudentNotifications({
  workspaceId,
  sector,
}: {
  workspaceId?: string;
  sector: string;
}) {
  const { hub, isLoading, markNotificationRead, markAllNotificationsRead } =
    useStudentEducation(workspaceId);
  const unread = hub.notifications.filter((n) => !n.readAt);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading notifications…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            {unread.length} unread · {hub.notifications.length} total
          </p>
        </div>
        {unread.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => void markAllNotificationsRead()}>
            <CheckCheck className="mr-2 h-4 w-4" />
            Mark all read
          </Button>
        )}
      </div>

      <ul className="space-y-2">
        {hub.notifications.map((n) => (
          <li
            key={n.id}
            className={cn(
              "flex gap-4 rounded-xl border border-border bg-card p-4 transition-colors",
              !n.readAt && "border-[var(--sector-primary)]/30 bg-[var(--sector-glow)]/20",
            )}
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
              style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
            >
              <Bell className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="font-medium">{n.title}</p>
                {!n.readAt && (
                  <Badge variant="default" className="text-[10px]">
                    New
                  </Badge>
                )}
              </div>
              {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
              <p className="mt-2 text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2">
              {n.linkView && (
                <Button variant="ghost" size="sm" asChild>
                  <Link
                    to="/dashboard/$sector"
                    params={{ sector }}
                    search={{ view: n.linkView, ws: workspaceId }}
                  >
                    Open
                  </Link>
                </Button>
              )}
              {!n.readAt && (
                <Button variant="outline" size="sm" onClick={() => void markNotificationRead(n.id)}>
                  Mark read
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {hub.notifications.length === 0 && (
        <Panel>
          <p className="text-center text-sm text-muted-foreground">No notifications yet.</p>
        </Panel>
      )}
    </div>
  );
}
