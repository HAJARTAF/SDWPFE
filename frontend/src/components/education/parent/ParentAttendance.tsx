import { format } from "date-fns";
import { AlertTriangle } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useParentEducation } from "@/modules/education/parent/useParentEducation";
import { ParentPageHeader } from "./ParentPageHeader";

const STATUS_LABEL: Record<string, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  excused: "Justified",
};

export function ParentAttendance({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, selectChild, selectedStudentId } = useParentEducation(workspaceId);
  const { records, summary } = hub.attendance;

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading attendance…</p>;
  }

  return (
    <div className="space-y-6">
      <ParentPageHeader
        title="Attendance & absences"
        subtitle="Absence history and attendance rate"
        children={hub.children}
        selectedId={selectedStudentId}
        onSelectChild={selectChild}
      />

      {summary.absences >= 3 && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          Repeated absences detected — consider contacting the teacher.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        <Panel className="p-4">
          <p className="text-xs text-muted-foreground">Attendance rate</p>
          <p className="text-2xl font-semibold">{summary.rate}%</p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs text-muted-foreground">Absences</p>
          <p className="text-2xl font-semibold">{summary.absences}</p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs text-muted-foreground">Late</p>
          <p className="text-2xl font-semibold">{summary.late}</p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs text-muted-foreground">Justified</p>
          <p className="text-2xl font-semibold">{summary.excused}</p>
        </Panel>
      </div>

      <Panel title="Absence history" subtitle="Chronological log">
        {records.length === 0 ? (
          <p className="text-sm text-muted-foreground">No records.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-4">Date</th>
                  <th className="pb-2 pr-4">Session</th>
                  <th className="pb-2 pr-4">Status</th>
                  <th className="pb-2">Notes</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r, i) => (
                  <tr key={r.id ?? i} className="border-b border-border/50">
                    <td className="py-2.5 pr-4">{format(new Date(r.date), "MMM d, yyyy")}</td>
                    <td className="py-2.5 pr-4">
                      {r.sessionTitle ?? r.course}
                      {r.startTime ? (
                        <span className="ml-1 text-xs text-muted-foreground">
                          ({r.startTime}
                          {r.endTime ? `–${r.endTime}` : ""})
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge variant={r.status === "absent" ? "destructive" : "secondary"}>
                        {STATUS_LABEL[r.status] ?? r.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-muted-foreground">{r.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
