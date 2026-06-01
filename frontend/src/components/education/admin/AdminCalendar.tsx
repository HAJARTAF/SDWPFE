import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { CalendarWidget } from "@/components/dashboard/widgets";
import { api, type TeacherWorkspaceEvent } from "@/lib/api";

export function AdminCalendar({ workspaceId }: { workspaceId?: string }) {
  const [events, setEvents] = useState<TeacherWorkspaceEvent[]>([]);

  useEffect(() => {
    if (!workspaceId) return;
    api.adminEducation
      .calendar(workspaceId)
      .then((r) => setEvents(r.events))
      .catch(() => setEvents([]));
  }, [workspaceId]);

  const calendarEvents = events.map((e) => ({
    date: format(new Date(e.startAt), "yyyy-MM-dd"),
    title: e.title,
    type: e.eventType ?? "Event",
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Calendar & scheduling</h1>
        <p className="text-sm text-muted-foreground">
          Classes, exams, meetings, and school events across all groups
        </p>
      </div>
      <CalendarWidget title="School calendar" events={calendarEvents} />
      <Panel title="All events" subtitle={`${events.length} scheduled`}>
        <ul className="max-h-96 space-y-2 overflow-y-auto text-sm">
          {events.map((e) => (
            <li key={e.id} className="rounded border border-border/60 px-3 py-2">
              <span className="font-medium">{e.title}</span>
              <span className="text-muted-foreground">
                {" "}
                · {format(new Date(e.startAt), "EEE MMM d, h:mm a")}
                {e.course ? ` · ${e.course}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
