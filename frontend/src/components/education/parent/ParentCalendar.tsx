import { useMemo, useState } from "react";
import { addDays, format, isSameDay, startOfWeek } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { useParentEducation } from "@/modules/education/parent/useParentEducation";
import type { CalendarViewMode } from "@/modules/education/parent/types";
import { ParentPageHeader } from "./ParentPageHeader";
import { EventCard } from "@/components/education/student/EventCard";
import { cn } from "@/lib/utils";

export function ParentCalendar({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, selectChild, selectedStudentId } = useParentEducation(workspaceId);
  const [selected, setSelected] = useState<Date>(new Date());
  const [view, setView] = useState<CalendarViewMode>("month");

  const events = hub.events.map((e) => ({
    ...e,
    priority: e.priority ?? "medium",
    teacherName: undefined,
  }));

  const dayEvents = useMemo(
    () => events.filter((e) => isSameDay(new Date(e.startAt), selected)),
    [events, selected],
  );

  const eventDates = useMemo(() => events.map((e) => new Date(e.startAt)), [events]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(selected, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selected]);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading calendar…</p>;
  }

  return (
    <div className="space-y-6">
      <ParentPageHeader
        title="Calendar"
        subtitle="Exams, deadlines, and school events"
        children={hub.children}
        selectedId={selectedStudentId}
        onSelectChild={selectChild}
      />

      <div className="flex gap-1 rounded-lg border border-border p-1 w-fit">
        {(["month", "week", "day"] as const).map((v) => (
          <Button
            key={v}
            size="sm"
            variant={view === v ? "default" : "ghost"}
            className={cn(
              "capitalize",
              view === v && "bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]",
            )}
            onClick={() => setView(v)}
          >
            {v}
          </Button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(260px,300px)_1fr]">
        <Panel className="p-2">
          <Calendar
            mode="single"
            selected={selected}
            onSelect={(d) => d && setSelected(d)}
            modifiers={{ hasEvent: eventDates }}
            modifiersClassNames={{
              hasEvent:
                "relative font-semibold after:absolute after:bottom-0.5 after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-[var(--sector-primary)]",
            }}
          />
        </Panel>

        <Panel title={format(selected, "EEEE, MMMM d")}>
          {view === "week" && (
            <div className="mb-4 grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground">
              {weekDays.map((d) => (
                <button
                  key={d.toISOString()}
                  type="button"
                  onClick={() => setSelected(d)}
                  className={cn(
                    "rounded-md py-2",
                    isSameDay(d, selected) &&
                      "bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]",
                  )}
                >
                  {format(d, "EEE d")}
                </button>
              ))}
            </div>
          )}
          {dayEvents.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No events scheduled</p>
          ) : (
            <ul className="space-y-3">
              {dayEvents.map((ev) => (
                <EventCard key={ev.id} event={ev} />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
