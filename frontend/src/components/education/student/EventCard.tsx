import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { StudentEducationEvent } from "@/modules/education/student/types";

const TYPE_STYLES: Record<string, string> = {
  exam: "border-l-red-500 bg-red-500/5",
  assignment: "border-l-amber-500 bg-amber-500/5",
  class: "border-l-blue-500 bg-blue-500/5",
  meeting: "border-l-violet-500 bg-violet-500/5",
  presentation: "border-l-emerald-500 bg-emerald-500/5",
};

const PRIORITY_DOT: Record<string, string> = {
  high: "bg-red-500",
  medium: "bg-amber-500",
  low: "bg-slate-400",
};

export function EventCard({ event }: { event: StudentEducationEvent }) {
  const start = new Date(event.startAt);
  const end = new Date(event.endAt);

  return (
    <li
      className={cn(
        "rounded-lg border border-l-4 border-border/60 p-4 transition-all hover:shadow-md",
        TYPE_STYLES[event.eventType] ?? "border-l-muted",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full",
              PRIORITY_DOT[event.priority] ?? PRIORITY_DOT.medium,
            )}
          />
          <h4 className="font-semibold leading-snug">{event.title}</h4>
        </div>
        <Badge variant="outline" className="text-[10px] capitalize">
          {event.eventType}
        </Badge>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {event.course}
        {event.teacherName ? ` · ${event.teacherName}` : ""}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {format(start, "h:mm a")} – {format(end, "h:mm a")}
        {event.room ? ` · ${event.room}` : ""}
      </p>
    </li>
  );
}
