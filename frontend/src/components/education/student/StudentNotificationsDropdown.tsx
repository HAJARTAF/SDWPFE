import { formatDistanceToNow } from "date-fns";
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";
import { cn } from "@/lib/utils";

export function StudentNotificationsDropdown({
  workspaceId,
  sector,
}: {
  workspaceId?: string;
  sector: string;
}) {
  const { hub, markNotificationRead } = useStudentEducation(workspaceId);
  const unread = hub.notifications.filter((n) => !n.readAt);
  const recent = hub.notifications.slice(0, 6);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-4 w-4" />
          {unread.length > 0 && (
            <span
              className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
              style={{ background: "var(--sector-primary)" }}
            >
              {unread.length > 9 ? "9+" : unread.length}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel>Notifications</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {recent.length === 0 ? (
          <DropdownMenuItem disabled>No notifications</DropdownMenuItem>
        ) : (
          recent.map((n) => (
            <DropdownMenuItem
              key={n.id}
              className={cn("flex flex-col items-start gap-1 py-2", !n.readAt && "bg-muted/50")}
              onClick={() => !n.readAt && void markNotificationRead(n.id)}
              asChild={Boolean(n.linkView)}
            >
              {n.linkView ? (
                <Link
                  to="/dashboard/$sector"
                  params={{ sector }}
                  search={{ view: n.linkView, ws: workspaceId }}
                  className="w-full"
                >
                  <span className="font-medium">{n.title}</span>
                  {n.body && (
                    <span className="line-clamp-1 text-xs text-muted-foreground">{n.body}</span>
                  )}
                  <span className="text-[10px] text-muted-foreground">
                    {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                  </span>
                </Link>
              ) : (
                <>
                  <span className="font-medium">{n.title}</span>
                  {n.body && (
                    <span className="line-clamp-1 text-xs text-muted-foreground">{n.body}</span>
                  )}
                </>
              )}
            </DropdownMenuItem>
          ))
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={{ view: "notifications", ws: workspaceId }}
            className="w-full justify-center text-center text-sm font-medium"
            style={{ color: "var(--sector-primary)" }}
          >
            View all notifications
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
