import { useState } from "react";
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  isSameMonth,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import type { GraphicDesignerHub } from "@/lib/api";
import { cn } from "@/lib/utils";

export function GdCalendar({ hub }: { hub: GraphicDesignerHub }) {
  const [month, setMonth] = useState(new Date());
  const [selected, setSelected] = useState<Date | null>(new Date());

  const days = eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) });
  const items = hub.calendarItems ?? [];
  const dayItems = items.filter((e) => selected && isSameDay(new Date(e.startAt), selected));
  const dayEvents = hub.events.filter((e) => selected && isSameDay(new Date(e.startAt), selected));
  const taskDeadlines = hub.tasks.filter(
    (t) => t.dueDate && selected && isSameDay(new Date(t.dueDate), selected),
  );

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h1 className="text-2xl font-semibold">Calendar & Deadlines</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Launches, reviews, revision deadlines & publication dates.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title={format(month, "MMMM yyyy")} subtitle="Monthly view" className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground mb-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const hasEvent = items.some((e) => isSameDay(new Date(e.startAt), day));
              const hasTask = items.some(
                (e) => e.kind === "task" && isSameDay(new Date(e.startAt), day),
              );
              const hasCampaign = items.some(
                (e) => e.kind === "campaign" && isSameDay(new Date(e.startAt), day),
              );
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => setSelected(day)}
                  className={cn(
                    "aspect-square rounded-md text-sm flex flex-col items-center justify-center gap-0.5 transition-colors",
                    !isSameMonth(day, month) && "text-muted-foreground/40",
                    selected && isSameDay(day, selected) && "bg-[var(--sector-primary)] text-white",
                    !(selected && isSameDay(day, selected)) && "hover:bg-muted",
                  )}
                >
                  {format(day, "d")}
                  {(hasEvent || hasTask || hasCampaign) && (
                    <span className="flex gap-0.5">
                      {hasEvent && (
                        <span className="h-1 w-1 rounded-full bg-[var(--sector-primary)]" />
                      )}
                      {hasTask && <span className="h-1 w-1 rounded-full bg-amber-500" />}
                      {hasCampaign && <span className="h-1 w-1 rounded-full bg-violet-500" />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel
          title={selected ? format(selected, "EEEE, MMM d") : "Select a day"}
          subtitle="Tasks & events"
        >
          <ul className="space-y-2 text-sm">
            {taskDeadlines.map((t) => (
              <li
                key={t.id}
                className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2"
              >
                <span className="text-xs text-amber-700 dark:text-amber-300">Deadline</span>
                <p className="font-medium">{t.title}</p>
              </li>
            ))}
            {dayEvents.map((e) => (
              <li key={e.id} className="rounded-lg border border-border px-3 py-2">
                <span className="text-xs text-muted-foreground capitalize">{e.eventType}</span>
                <p className="font-medium">{e.title}</p>
              </li>
            ))}
            {!dayItems.length && !taskDeadlines.length && !dayEvents.length && (
              <p className="text-muted-foreground text-center py-6">Nothing scheduled.</p>
            )}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
