import { Calendar, CheckSquare, Layers, MessageSquare } from "lucide-react";
import type { UserHubResponse } from "@/lib/api";

export function HubSummary({ summary }: { summary: UserHubResponse["summary"] }) {
  const items = [
    { icon: Layers, label: "Workspaces", value: summary.workspaceCount },
    { icon: MessageSquare, label: "Conversations", value: summary.conversationCount },
    { icon: CheckSquare, label: "Tâches à venir", value: summary.upcomingTasks },
    { icon: Calendar, label: "Réunions", value: summary.upcomingMeetings },
  ];

  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(({ icon: Icon, label, value }) => (
        <div
          key={label}
          className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <div className="text-2xl font-semibold tabular-nums">{value}</div>
            <div className="text-xs text-muted-foreground">{label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
