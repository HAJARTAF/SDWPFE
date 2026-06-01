import { format, parseISO } from "date-fns";
import type { DesignWorkflowCalendar, DesignWorkflowEntry } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { WorkflowEntryComments } from "./WorkflowEntryComments";

const STATUS_COLORS: Record<string, string> = {
  completed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  blocked: "bg-red-500/15 text-red-700 dark:text-red-400",
  waiting_review: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
  in_progress: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  started: "bg-muted text-muted-foreground",
};

export function TeamCalendarWidget({
  calendar,
  selectedDate,
  onSelectDate,
  compact,
}: {
  calendar?: DesignWorkflowCalendar;
  selectedDate?: Date;
  onSelectDate?: (d: Date) => void;
  compact?: boolean;
}) {
  const days = calendar?.days ?? [];
  const selectedKey = selectedDate
    ? format(selectedDate, "yyyy-MM-dd")
    : format(new Date(), "yyyy-MM-dd");

  return (
    <div className={cn("space-y-3", compact && "text-sm")}>
      <div className="flex flex-wrap gap-2">
        {days.length === 0 ? (
          <p className="text-sm text-muted-foreground">No workflow updates in this range.</p>
        ) : (
          days.map((day) => {
            const dayLabel = day.date.slice(0, 10);
            const active = dayLabel === selectedKey;
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => onSelectDate?.(parseISO(day.date))}
                className={cn(
                  "min-w-[4.5rem] rounded-lg border px-2 py-2 text-left transition-colors",
                  active && "border-primary bg-primary/5",
                )}
              >
                <p className="text-xs font-medium">{format(parseISO(day.date), "MMM d")}</p>
                <p className="text-lg font-semibold">{day.entries.length}</p>
                <p className="text-[10px] text-muted-foreground">
                  {day.activeUsers} active · {Math.round(day.totalHours)}h
                </p>
                {day.blockedCount > 0 ? (
                  <Badge variant="destructive" className="mt-1 h-4 px-1 text-[9px]">
                    {day.blockedCount} blocked
                  </Badge>
                ) : null}
              </button>
            );
          })
        )}
      </div>
      {!compact && calendar?.summary ? (
        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
          <span>{calendar.summary.activeUsers} active members</span>
          <span>·</span>
          <span>{calendar.summary.inactiveUsers} quiet</span>
          <span>·</span>
          <span>{calendar.summary.overdueTasks} overdue tasks</span>
        </div>
      ) : null}
    </div>
  );
}

export function WorkflowEntryList({
  entries,
  workspaceId,
  allowComments,
  onCommentPosted,
}: {
  entries: DesignWorkflowEntry[];
  workspaceId?: string;
  allowComments?: boolean;
  onCommentPosted?: () => void;
}) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">No entries for this day.</p>;
  }
  return (
    <ul className="space-y-2">
      {entries.map((e) => (
        <li key={e.id} className="rounded-lg border px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">{e.title}</span>
            <Badge className={STATUS_COLORS[e.status] ?? ""} variant="secondary">
              {e.status.replace(/_/g, " ")}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {e.userName ?? "Member"}
            {e.projectName ? ` · ${e.projectName}` : ""}
            {e.progress != null ? ` · ${e.progress}%` : ""}
            {e.workedHours ? ` · ${e.workedHours}h` : ""}
          </p>
          {e.description ? (
            <p className="mt-1 text-sm text-muted-foreground">{e.description}</p>
          ) : null}
          {e.blockers ? (
            <p className="mt-1 text-sm text-destructive">Blocker: {e.blockers}</p>
          ) : null}
          {allowComments && workspaceId ? (
            <WorkflowEntryComments
              workspaceId={workspaceId}
              entryId={e.id}
              onPosted={onCommentPosted}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
