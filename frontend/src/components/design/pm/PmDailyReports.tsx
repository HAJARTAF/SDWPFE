import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useState } from "react";
import { WorkflowEntryList } from "../workflow/TeamCalendarWidget";

export function PmDailyReports({
  workspaceId,
  members = [],
}: {
  workspaceId?: string;
  members?: Array<{ userId: string; name: string }>;
}) {
  const [userId, setUserId] = useState<string>("all");

  const reportsQuery = useQuery({
    queryKey: ["design-daily-reports-pm", workspaceId, userId],
    queryFn: () =>
      api.designWorkflow.listDailyReports(workspaceId!, {
        mine: "false",
        ...(userId !== "all" ? { userId } : {}),
      }),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  const reports = reportsQuery.data?.reports ?? [];

  return (
    <Panel title="Daily reports">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select value={userId} onValueChange={setUserId}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Filter by member" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All members</SelectItem>
            {members.map((m) => (
              <SelectItem key={m.userId} value={m.userId}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">{reports.length} reports</span>
      </div>
      {reportsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <WorkflowEntryList entries={reports} />
      )}
    </Panel>
  );
}
