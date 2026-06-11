import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { addMonths, endOfMonth, format, isSameDay, startOfMonth, subMonths } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/dashboard/widgets";
import { Label } from "@/components/ui/label";
import { api, type CustomCalendarEvent, type CustomDailyLog } from "@/lib/api";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import { cn } from "@/lib/utils";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";

function LogDetail({ log }: { log: CustomDailyLog }) {
  return (
    <li className="rounded-lg border border-border/60 bg-card px-3 py-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-medium">{log.title}</p>
        <span className="text-xs text-muted-foreground">
          {format(new Date(log.logDate), "MMM d, yyyy")}
        </span>
      </div>
      {log.projectName ? (
        <p className="mt-1 text-xs text-muted-foreground">Project: {log.projectName}</p>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {log.timeSpentMinutes != null && log.timeSpentMinutes > 0 ? (
          <Badge variant="secondary" className="text-xs font-normal">
            {log.timeSpentMinutes} min
          </Badge>
        ) : null}
        {log.completionPercentage != null ? (
          <Badge variant="secondary" className="text-xs font-normal">
            {log.completionPercentage}% done
          </Badge>
        ) : null}
        {log.approvalStatus && log.approvalStatus !== "none" ? (
          <Badge variant="outline" className="text-xs font-normal capitalize">
            {log.approvalStatus.replace(/_/g, " ")}
          </Badge>
        ) : null}
      </div>
      {log.description ? (
        <p className="mt-2 text-xs text-muted-foreground whitespace-pre-wrap">{log.description}</p>
      ) : null}
      {log.blockers ? (
        <p className="mt-2 rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-800 dark:text-amber-200">
          Blockers: {log.blockers}
        </p>
      ) : null}
      {log.notes ? <p className="mt-1 text-xs text-muted-foreground">Notes: {log.notes}</p> : null}
    </li>
  );
}

function EventDetail({ event }: { event: CustomCalendarEvent }) {
  return (
    <li className="rounded-lg border border-border/60 bg-card px-3 py-2 text-sm">
      <p className="font-medium">{event.title}</p>
      <p className="text-xs capitalize text-muted-foreground">
        {event.allDay ? "All day" : format(new Date(event.startAt), "h:mm a")}
        {event.eventType ? ` · ${event.eventType.replace(/-/g, " ")}` : ""}
        {event.projectName ? ` · ${event.projectName}` : ""}
      </p>
      {event.description ? (
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{event.description}</p>
      ) : null}
    </li>
  );
}

export function CustomMemberCalendars({
  workspaceId,
  workspaceContext: _workspaceContext,
  previewRole: _previewRole,
}: {
  workspaceId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const { hub } = useCustomProductivity(workspaceId);
  const [userId, setUserId] = useState("");
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState<Date>(() => new Date());

  const range = useMemo(() => {
    const from = startOfMonth(month);
    const to = endOfMonth(month);
    return { from: from.toISOString(), to: to.toISOString() };
  }, [month]);

  useEffect(() => {
    if (!userId && hub.members.length > 0) {
      setUserId(hub.members[0].userId);
    }
  }, [hub.members, userId]);

  const calQuery = useQuery({
    queryKey: ["custom-member-calendar", workspaceId, userId, range.from, range.to],
    queryFn: () =>
      api.customProductivity.getMemberCalendar(workspaceId!, userId, {
        from: range.from,
        to: range.to,
      }),
    enabled: Boolean(workspaceId && userId),
  });

  const member = hub.members.find((m) => m.userId === userId);
  const events = useMemo(() => calQuery.data?.events ?? [], [calQuery.data?.events]);
  const logs = useMemo(() => calQuery.data?.logs ?? [], [calQuery.data?.logs]);
  const summary = calQuery.data?.summary;

  const logDates = useMemo(() => logs.map((l) => new Date(l.logDate)), [logs]);
  const eventDates = useMemo(() => events.map((e) => new Date(e.startAt)), [events]);

  const selectedLogs = useMemo(
    () => logs.filter((l) => isSameDay(new Date(l.logDate), selected)),
    [logs, selected],
  );
  const selectedEvents = useMemo(
    () => events.filter((e) => isSameDay(new Date(e.startAt), selected)),
    [events, selected],
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Member calendars</h1>
        <p className="text-sm text-muted-foreground">
          Open any member&apos;s calendar and daily logs to monitor productivity.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-[220px] flex-1 space-y-1">
          <Label>Team member</Label>
          <select
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
          >
            <option value="">Select member…</option>
            {hub.members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name} ({m.workspaceRole})
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-border p-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={() => setMonth((m) => subMonths(m, 1))}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[120px] px-2 text-center text-sm font-medium">
            {format(month, "MMMM yyyy")}
          </span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={() => setMonth((m) => addMonths(m, 1))}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {userId ? (
        <>
          {member ? (
            <div className="flex flex-wrap gap-3">
              <Badge variant="secondary" className="text-sm font-normal">
                {member.name}
              </Badge>
              <Badge variant="outline" className="capitalize font-normal">
                {member.workspaceRole}
              </Badge>
              {summary ? (
                <>
                  <Badge variant="outline" className="font-normal">
                    {summary.logCount} daily logs
                  </Badge>
                  <Badge variant="outline" className="font-normal">
                    {summary.eventCount} calendar items
                  </Badge>
                  <Badge variant="outline" className="font-normal">
                    {summary.minutesLogged} min logged
                  </Badge>
                </>
              ) : null}
            </div>
          ) : null}

          {calQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading calendar…</p>
          ) : calQuery.isError ? (
            <p className="text-sm text-destructive">Could not load member calendar.</p>
          ) : (
            <div className="grid gap-6 xl:grid-cols-[minmax(280px,320px)_1fr]">
              <Panel className="p-2" title="Calendar" subtitle={format(month, "MMMM yyyy")}>
                <Calendar
                  mode="single"
                  month={month}
                  onMonthChange={setMonth}
                  selected={selected}
                  onSelect={(d) => d && setSelected(d)}
                  modifiers={{
                    hasLog: logDates,
                    hasEvent: eventDates,
                  }}
                  modifiersClassNames={{
                    hasLog:
                      "relative font-semibold after:absolute after:bottom-0.5 after:left-[35%] after:h-1 after:w-1 after:rounded-full after:bg-emerald-600",
                    hasEvent:
                      "relative font-semibold after:absolute after:bottom-0.5 after:left-[65%] after:h-1 after:w-1 after:rounded-full after:bg-[var(--sector-primary)]",
                  }}
                />
                <p className="mt-2 px-2 text-[10px] text-muted-foreground">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-600 align-middle mr-1" />
                  Daily log
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--sector-primary)] align-middle mx-1 ml-3" />
                  Event / deadline
                </p>
              </Panel>

              <div className="space-y-4">
                <Panel
                  title={format(selected, "EEEE, MMMM d")}
                  subtitle={`${selectedEvents.length} events · ${selectedLogs.length} logs`}
                >
                  {selectedEvents.length === 0 && selectedLogs.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      Nothing logged or scheduled on this day.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {selectedEvents.length > 0 ? (
                        <div>
                          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Calendar
                          </p>
                          <ul className="space-y-2">
                            {selectedEvents.map((e) => (
                              <EventDetail key={e.id} event={e} />
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {selectedLogs.length > 0 ? (
                        <div>
                          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            Daily logs
                          </p>
                          <ul className="space-y-2">
                            {selectedLogs.map((l) => (
                              <LogDetail key={l.id} log={l} />
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  )}
                </Panel>

                <Panel title="All daily logs this month" subtitle={`${logs.length} entries`}>
                  {logs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No daily logs for {member?.name ?? "this member"} in{" "}
                      {format(month, "MMMM yyyy")}. Try another month or confirm they submitted logs
                      from Daily work log.
                    </p>
                  ) : (
                    <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                      {logs.map((l) => (
                        <li key={l.id}>
                          <button
                            type="button"
                            className={cn(
                              "w-full rounded-lg border border-border/60 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50",
                              isSameDay(new Date(l.logDate), selected) &&
                                "border-[var(--sector-primary)] bg-[var(--sector-glow)]",
                            )}
                            onClick={() => setSelected(new Date(l.logDate))}
                          >
                            <div className="flex justify-between gap-2">
                              <span className="font-medium">{l.title}</span>
                              <span className="shrink-0 text-xs text-muted-foreground">
                                {format(new Date(l.logDate), "MMM d")}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {l.timeSpentMinutes ?? 0} min
                              {l.completionPercentage != null
                                ? ` · ${l.completionPercentage}%`
                                : ""}
                            </p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Select a team member to view their calendar.
        </p>
      )}
    </div>
  );
}
