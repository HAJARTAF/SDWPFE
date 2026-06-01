import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import type { DesignWorkflowCalendar } from "@/lib/api";
import { WorkflowEntryList } from "../workflow/TeamCalendarWidget";

export function PmTeamActivity({ calendar }: { calendar?: DesignWorkflowCalendar }) {
  const entries = calendar?.entries ?? [];
  const inactive = calendar?.summary.inactiveMembers ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Latest team updates">
        <WorkflowEntryList entries={entries.slice(0, 12)} />
      </Panel>
      <Panel title="Quiet members (period)">
        {inactive.length === 0 ? (
          <p className="text-sm text-muted-foreground">Everyone logged activity.</p>
        ) : (
          <ul className="space-y-2">
            {inactive.map((m) => (
              <li
                key={m.userId}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
              >
                <span>{m.name}</span>
                <Badge variant="outline">No updates</Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
