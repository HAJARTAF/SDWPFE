import { useQuery } from "@tanstack/react-query";
import { format, isSameDay, parseISO } from "date-fns";
import { useState } from "react";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Panel } from "@/components/dashboard/widgets";
import { PmLoading } from "./PmLayout";

const KIND_LABELS: Record<string, string> = {
  milestone: "Milestone",
  task: "Task",
  meeting: "Meeting",
  deadline: "Deadline",
  scheduled_post: "Scheduled post",
  event: "Event",
};

export function PmProjectCalendarTab({
  workspaceId,
  projectId,
}: {
  workspaceId: string;
  projectId: string;
}) {
  const [selected, setSelected] = useState<Date>(new Date());

  const calQuery = useQuery({
    queryKey: ["pm-project-calendar", workspaceId, projectId],
    queryFn: () => api.designPm.getProjectCalendar(workspaceId, projectId),
    enabled: Boolean(workspaceId && projectId),
  });

  if (calQuery.isLoading) return <PmLoading />;

  const data = calQuery.data;
  if (!data) {
    return <p className="text-sm text-muted-foreground">Could not load project calendar.</p>;
  }

  const dayItems = data.items.filter((item) => {
    const d = item.startAt ?? item.endAt;
    return d && isSameDay(parseISO(String(d)), selected);
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <div>
        <Calendar mode="single" selected={selected} onSelect={(d) => d && setSelected(d)} />
        {data.projectDueDate ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Project deadline: {format(new Date(data.projectDueDate), "MMM d, yyyy")}
          </p>
        ) : null}
      </div>
      <Panel title={format(selected, "EEEE, MMM d")} subtitle="Deadlines, tasks, milestones, posts">
        {dayItems.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing scheduled this day.</p>
        ) : (
          <ul className="space-y-2">
            {dayItems.map((item) => (
              <li
                key={`${item.kind}-${item.id}`}
                className="flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.startAt
                      ? format(parseISO(String(item.startAt)), "h:mm a")
                      : "All day"}
                  </p>
                </div>
                <Badge variant="outline">{KIND_LABELS[item.kind] ?? item.kind}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <div className="lg:col-span-2">
      <Panel title="Upcoming (120 days)">
        {data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No calendar items yet.</p>
        ) : (
          <ul className="max-h-64 space-y-2 overflow-y-auto text-sm">
            {[...data.items]
              .sort(
                (a, b) =>
                  new Date(a.startAt ?? 0).getTime() - new Date(b.startAt ?? 0).getTime(),
              )
              .slice(0, 20)
              .map((item) => (
                <li
                  key={`${item.kind}-${item.id}-up`}
                  className="flex justify-between gap-2 border-b border-border/40 py-2"
                >
                  <span>{item.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {item.startAt
                      ? format(parseISO(String(item.startAt)), "MMM d")
                      : "—"}
                  </span>
                </li>
              ))}
          </ul>
        )}
      </Panel>
      </div>
    </div>
  );
}
