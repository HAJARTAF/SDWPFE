import { useState } from "react";
import { format, isSameDay } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { Panel } from "@/components/dashboard/widgets";
import { useDesignWorkflow } from "@/modules/design/useDesignWorkflow";
import { DailyProgressForm } from "./DailyProgressForm";
import { TeamCalendarWidget, WorkflowEntryList } from "./TeamCalendarWidget";
import { PmLoading, PmOfflineBanner, PmPage } from "../pm/PmLayout";

export function MyDailyWorkflow({ workspaceId }: { workspaceId?: string }) {
  const [selected, setSelected] = useState<Date>(new Date());
  const { calendar, reports, isLoading, isOffline, invalidateAll } = useDesignWorkflow(
    workspaceId,
    { mode: "weekly", scope: "mine" },
  );

  if (!workspaceId) return null;
  if (isLoading) return <PmLoading />;

  const dayEntries = (calendar?.entries ?? []).filter((e) =>
    e.workDate ? isSameDay(new Date(e.workDate), selected) : false,
  );
  const recentReports = reports.slice(0, 8);

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <div>
        <h1 className="text-2xl font-semibold">Daily workflow</h1>
        <p className="text-sm text-muted-foreground">
          Travail effectué, avancement, temps et difficultés — visible par le Project Manager.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Panel title="My calendar">
          <Calendar mode="single" selected={selected} onSelect={(d) => d && setSelected(d)} />
          <div className="mt-4">
            <TeamCalendarWidget
              calendar={calendar}
              selectedDate={selected}
              onSelectDate={setSelected}
              compact
            />
          </div>
        </Panel>
        <div className="space-y-6">
          <DailyProgressForm
            workspaceId={workspaceId}
            projects={calendar?.projects}
            tasks={calendar?.tasks}
            onSaved={() => void invalidateAll()}
          />
          <Panel title={`Activity · ${format(selected, "MMM d, yyyy")}`}>
            <WorkflowEntryList entries={dayEntries} />
          </Panel>
          <Panel title="Recent reports">
            {recentReports.length === 0 ? (
              <p className="text-sm text-muted-foreground">No reports yet.</p>
            ) : (
              <WorkflowEntryList entries={recentReports} />
            )}
          </Panel>
        </div>
      </div>
    </PmPage>
  );
}
