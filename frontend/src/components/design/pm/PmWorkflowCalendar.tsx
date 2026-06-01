import { useState } from "react";
import { format, isSameDay } from "date-fns";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Panel } from "@/components/dashboard/widgets";
import { useDesignWorkflow } from "@/modules/design/useDesignWorkflow";
import { TeamCalendarWidget, WorkflowEntryList } from "../workflow/TeamCalendarWidget";
import { PmTeamActivity } from "./PmTeamActivity";
import { PmDailyReports } from "./PmDailyReports";
import { PmProgressOverview } from "./PmProgressOverview";
import { PmLoading, PmOfflineBanner, PmPage } from "./PmLayout";

type ViewTab = "calendar" | "activity" | "reports" | "analytics";

export function PmWorkflowCalendar({ workspaceId }: { workspaceId?: string }) {
  const [mode, setMode] = useState("weekly");
  const [userFilter, setUserFilter] = useState("all");
  const [projectFilter, setProjectFilter] = useState("all");
  const [tab, setTab] = useState<ViewTab>("calendar");
  const [selected, setSelected] = useState<Date>(new Date());

  const params: Record<string, string> = {
    mode,
    scope: "team",
    ...(userFilter !== "all" ? { userId: userFilter } : {}),
    ...(projectFilter !== "all" ? { projectId: projectFilter } : {}),
  };

  const { calendar, isLoading, isOffline, refresh } = useDesignWorkflow(workspaceId, params);

  if (!workspaceId) return null;
  if (isLoading) return <PmLoading />;

  const dayEntries = (calendar?.entries ?? []).filter((e) =>
    e.workDate ? isSameDay(new Date(e.workDate), selected) : false,
  );
  const members = calendar?.members ?? [];
  const projects = calendar?.projects ?? [];

  const tabs: { id: ViewTab; label: string }[] = [
    { id: "calendar", label: "Team calendar" },
    { id: "activity", label: "Live activity" },
    { id: "reports", label: "Daily reports" },
    { id: "analytics", label: "Productivity" },
  ];

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Team workflow calendar</h1>
          <p className="text-sm text-muted-foreground">
            Monitor daily progress, blockers, and workload across the design team.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refresh()}>
          Refresh
        </Button>
      </div>

      {calendar?.summary ? (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xl font-semibold">{calendar.summary.totalEntries}</p>
            <p className="text-xs text-muted-foreground">Updates in range</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xl font-semibold">{calendar.summary.activeUsers}</p>
            <p className="text-xs text-muted-foreground">Active members</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xl font-semibold">{calendar.summary.overdueTasks}</p>
            <p className="text-xs text-muted-foreground">Overdue tasks</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xl font-semibold">{calendar.summary.blockedTasks}</p>
            <p className="text-xs text-muted-foreground">Blocked tasks</p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Button
            key={t.id}
            variant={tab === t.id ? "default" : "outline"}
            size="sm"
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {tab === "calendar" ? (
        <>
          <div className="flex flex-wrap gap-3">
            <Select value={mode} onValueChange={setMode}>
              <SelectTrigger className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
            <Select value={userFilter} onValueChange={setUserFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Member" />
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
            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Project" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All projects</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
            <Panel title="Timeline">
              <Calendar mode="single" selected={selected} onSelect={(d) => d && setSelected(d)} />
              <div className="mt-4">
                <TeamCalendarWidget
                  calendar={calendar}
                  selectedDate={selected}
                  onSelectDate={setSelected}
                />
              </div>
            </Panel>
            <Panel title={`Day detail · ${format(selected, "MMM d, yyyy")}`}>
              <WorkflowEntryList
                entries={dayEntries}
                workspaceId={workspaceId}
                allowComments
                onCommentPosted={() => void refresh()}
              />
            </Panel>
          </div>
        </>
      ) : null}

      {tab === "activity" ? <PmTeamActivity calendar={calendar} /> : null}
      {tab === "reports" ? <PmDailyReports workspaceId={workspaceId} members={members} /> : null}
      {tab === "analytics" ? <PmProgressOverview workspaceId={workspaceId} /> : null}
    </PmPage>
  );
}
