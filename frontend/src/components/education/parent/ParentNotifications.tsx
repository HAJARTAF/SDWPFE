import { format } from "date-fns";
import { Link } from "@tanstack/react-router";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useParentEducation } from "@/modules/education/parent/useParentEducation";
import { ParentPageHeader } from "./ParentPageHeader";
import { cn } from "@/lib/utils";

export function ParentNotifications({
  workspaceId,
  sector,
}: {
  workspaceId?: string;
  sector: string;
}) {
  const {
    hub,
    isLoading,
    selectChild,
    selectedStudentId,
    markNotificationRead,
    markAllNotificationsRead,
  } = useParentEducation(workspaceId);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading notifications…</p>;
  }

  return (
    <div className="space-y-6">
      <ParentPageHeader
        title="Notifications"
        subtitle="Grades, absences, deadlines, and teacher messages"
        children={hub.children}
        selectedId={selectedStudentId}
        onSelectChild={selectChild}
      />

      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => markAllNotificationsRead()}>
          Mark all read
        </Button>
      </div>

      <Panel title="Alerts" subtitle={`${hub.stats.unreadNotifications} unread`}>
        {hub.notifications.length === 0 ? (
          <p className="text-sm text-muted-foreground">No notifications.</p>
        ) : (
          <ul className="space-y-3">
            {hub.notifications.map((n) => {
              const unread = !n.read && !n.readAt;
              return (
                <li
                  key={n.id}
                  className={cn(
                    "rounded-lg border border-border/60 p-4",
                    unread && "border-[var(--sector-primary)]/30 bg-[var(--sector-glow)]",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{n.title}</p>
                      {n.body && <p className="mt-1 text-sm text-muted-foreground">{n.body}</p>}
                    </div>
                    <Badge variant="outline" className="shrink-0 capitalize">
                      {n.type}
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(n.createdAt), "MMM d, h:mm a")}
                    </span>
                    <div className="flex gap-2">
                      {unread && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => markNotificationRead(n.id)}
                        >
                          Mark read
                        </Button>
                      )}
                      {n.linkView && (
                        <Button variant="ghost" size="sm" asChild>
                          <Link
                            to="/dashboard/$sector"
                            params={{ sector }}
                            search={{ view: n.linkView, ws: workspaceId }}
                          >
                            View
                          </Link>
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Teachers" subtitle="Contact instructors via messaging">
        <ul className="space-y-2">
          {hub.teachers.map((t) => (
            <li
              key={t.id}
              className="flex justify-between rounded-lg border border-border/60 px-3 py-2 text-sm"
            >
              <span className="font-medium">{t.name}</span>
              <span className="text-muted-foreground">{t.email}</span>
            </li>
          ))}
        </ul>
        <Button className="mt-4" variant="outline" size="sm" asChild>
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={{ view: "messages", ws: workspaceId }}
          >
            Open teacher messaging
          </Link>
        </Button>
      </Panel>
    </div>
  );
}
