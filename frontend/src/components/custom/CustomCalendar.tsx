import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { addDays, format, isSameDay, startOfWeek } from "date-fns";
import { Plus } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { api, type CustomCalendarEvent } from "@/lib/api";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import { cn } from "@/lib/utils";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { customSectorWriteAllowed } from "@/modules/custom/customWriteAccess";
import { CustomCreateCalendarEventSheet } from "./CustomCreateCalendarEventSheet";

type ViewMode = "month" | "week" | "day";

export function CustomCalendar({
  workspaceId,
  personalOnly = false,
  workspaceContext,
  previewRole,
}: {
  workspaceId?: string;
  personalOnly?: boolean;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const { hub, isOffline } = useCustomProductivity(workspaceId);
  const canCreateEvents = customSectorWriteAllowed(workspaceContext, previewRole, "calendarWrite");
  const [selected, setSelected] = useState<Date>(new Date());
  const [view, setView] = useState<ViewMode>("month");
  const [eventSheetOpen, setEventSheetOpen] = useState(false);

  const eventsQuery = useQuery({
    queryKey: ["custom-calendar", workspaceId, personalOnly],
    queryFn: () => api.customProductivity.listCalendar(workspaceId!, { mine: personalOnly }),
    enabled: Boolean(workspaceId && !isOffline),
    retry: false,
  });

  const events: CustomCalendarEvent[] = isOffline
    ? hub.upcomingEvents
    : (eventsQuery.data?.events ?? hub.upcomingEvents);

  const dayEvents = useMemo(
    () => events.filter((e) => isSameDay(new Date(e.startAt), selected)),
    [events, selected],
  );

  const weekDays = useMemo(() => {
    const start = startOfWeek(selected, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selected]);

  const eventDates = useMemo(() => events.map((e) => new Date(e.startAt)), [events]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {personalOnly ? "My calendar" : "Calendar"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {personalOnly
              ? "Your work schedule, meetings, deadlines, and progress updates"
              : "Team deadlines, meetings, reminders, and milestones"}
          </p>
        </div>
        <div className="flex gap-2">
          <div className="flex gap-1 rounded-lg border border-border p-1">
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
          {!isOffline && workspaceId && canCreateEvents ? (
            <Button size="sm" variant="outline" onClick={() => setEventSheetOpen(true)}>
              <Plus className="mr-2 h-4 w-4" /> Add event
            </Button>
          ) : null}
        </div>
      </div>

      {workspaceId && !isOffline && canCreateEvents ? (
        <CustomCreateCalendarEventSheet
          open={eventSheetOpen}
          onOpenChange={setEventSheetOpen}
          workspaceId={workspaceId}
          defaultDate={selected}
          projects={hub.projects}
          personalScope={personalOnly}
          queryKeysToInvalidate={[["custom-calendar", workspaceId, personalOnly]]}
        />
      ) : null}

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

        <div className="space-y-4">
          {view === "week" ? (
            <div className="grid grid-cols-7 gap-2">
              {weekDays.map((d) => {
                const dayItems = events.filter((e) => isSameDay(new Date(e.startAt), d));
                return (
                  <div
                    key={d.toISOString()}
                    className={cn(
                      "rounded-lg border border-border p-2 min-h-[100px]",
                      isSameDay(d, selected) &&
                        "border-[var(--sector-primary)] bg-[var(--sector-glow)]",
                    )}
                    onClick={() => setSelected(d)}
                  >
                    <p className="text-xs font-medium">{format(d, "EEE d")}</p>
                    {dayItems.slice(0, 2).map((e) => (
                      <p key={e.id} className="mt-1 truncate text-[10px] text-muted-foreground">
                        {e.title}
                      </p>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : null}

          <Panel
            title={format(selected, "EEEE, MMMM d")}
            subtitle={view === "day" ? "Day view" : "Selected day"}
          >
            {dayEvents.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No events or deadlines on this day — add an event, set task due dates, or create a
                project to see it here.
              </p>
            ) : (
              <ul className="space-y-3">
                {dayEvents.map((e) => (
                  <li
                    key={e.id}
                    className="flex items-start gap-3 rounded-lg border border-border/60 bg-card px-3 py-2"
                  >
                    <div className="text-xs text-muted-foreground whitespace-nowrap">
                      {e.allDay ? "All day" : format(new Date(e.startAt), "h:mm a")}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{e.title}</p>
                      <p className="text-xs capitalize text-muted-foreground">
                        {[
                          e.calendarSource === "task_due"
                            ? "Task due"
                            : e.calendarSource === "task_created"
                              ? "Task"
                              : e.calendarSource === "project_created"
                                ? "Project started"
                                : null,
                          e.projectName?.trim(),
                          e.eventType?.replace(/-/g, " "),
                          e.priority,
                          e.status?.replace(/_/g, " "),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {e.description ? (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {e.description}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
