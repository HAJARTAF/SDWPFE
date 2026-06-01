import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import type { DesignClientHub } from "@/lib/api";

export function ClCalendar({ hub }: { hub: DesignClientHub }) {
  const projectName = (id?: string) =>
    hub.projects.find((p) => p.id === id)?.name ?? "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Calendar</h1>
        <p className="text-sm text-muted-foreground">
          Deadlines, review meetings, and campaign dates for your projects.
        </p>
      </div>

      <Panel title="Schedule">
        {hub.calendarItems.length === 0 ? (
          <p className="text-sm text-muted-foreground">No upcoming events.</p>
        ) : (
          <ul className="space-y-2">
            {hub.calendarItems.map((e) => (
              <li
                key={e.id}
                className="flex flex-col gap-1 rounded-lg border border-border/60 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">{e.title}</p>
                  {e.projectId && (
                    <p className="text-xs text-muted-foreground">{projectName(e.projectId)}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{e.kind}</Badge>
                  <span className="text-sm text-muted-foreground">
                    {format(new Date(e.startAt), "EEE, MMM d")}
                    {e.endAt &&
                      e.endAt !== e.startAt &&
                      ` – ${format(new Date(e.endAt), "MMM d")}`}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
