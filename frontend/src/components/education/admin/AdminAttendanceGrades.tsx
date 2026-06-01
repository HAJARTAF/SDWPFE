import { useCallback, useEffect, useState } from "react";
import { format, addWeeks, subWeeks } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import {
  api,
  type AdminAttendanceGradeTree,
  type AdminAttendanceSessionColumn,
  type AdminWeeklyAttendance,
} from "@/lib/api";
import { cn } from "@/lib/utils";

function statusColor(status: string | null) {
  if (!status) return "bg-muted";
  if (status === "present" || status === "excused") return "bg-emerald-500/20 text-emerald-700";
  if (status === "late") return "bg-amber-500/20 text-amber-700";
  return "bg-rose-500/20 text-rose-700";
}

export function AdminAttendanceGrades({ workspaceId }: { workspaceId?: string }) {
  const [tree, setTree] = useState<AdminAttendanceGradeTree | null>(null);
  const [gradeId, setGradeId] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState(new Date());
  const [weekly, setWeekly] = useState<AdminWeeklyAttendance | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    api.adminEducation
      .attendanceGrades(workspaceId)
      .then(setTree)
      .catch(() => setTree(null));
  }, [workspaceId]);

  const loadWeekly = useCallback(async () => {
    if (!workspaceId || !groupId) return;
    const data = await api.adminEducation.attendanceWeekly(
      workspaceId,
      groupId,
      weekStart.toISOString(),
    );
    setWeekly(data);
  }, [workspaceId, groupId, weekStart]);

  useEffect(() => {
    void loadWeekly();
  }, [loadWeekly]);

  const selectedGrade = tree?.grades.find((g) => g.id === gradeId);
  const groups = selectedGrade?.groups ?? tree?.unassignedGroups ?? [];
  const sessions: AdminAttendanceSessionColumn[] = weekly?.weekly.sessions ?? [];
  const daysWithSessions = weekly?.weekly.daysWithSessions ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Attendance</h1>
        <p className="text-sm text-muted-foreground">
          Select a grade and class to review attendance per course and time slot for each day of the
          week
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <Panel title="Grades" subtitle="Year levels">
          <ul className="space-y-1">
            {tree?.grades.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  className={cn(
                    "w-full rounded-lg px-3 py-2 text-left text-sm transition-colors",
                    gradeId === g.id
                      ? "bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]"
                      : "hover:bg-muted",
                  )}
                  onClick={() => {
                    setGradeId(g.id);
                    setGroupId(null);
                  }}
                >
                  {g.name}
                  <span className="ml-2 text-xs opacity-80">({g.groups.length})</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="space-y-4">
          <Panel title="Classes" subtitle={selectedGrade ? selectedGrade.name : "All groups"}>
            <div className="flex flex-wrap gap-2">
              {groups.map((gr) => (
                <button
                  key={gr.id}
                  type="button"
                  onClick={() => setGroupId(gr.id)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm transition-colors",
                    groupId === gr.id
                      ? "border-[var(--sector-primary)] bg-[var(--sector-glow)]"
                      : "hover:bg-muted",
                  )}
                >
                  {gr.name}
                  <span className="ml-2 text-xs text-muted-foreground">
                    {gr.studentCount}
                    {"attendanceRate" in gr && gr.attendanceRate != null
                      ? ` · ${gr.attendanceRate}%`
                      : ""}
                  </span>
                </button>
              ))}
              {groups.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Select a grade or create groups first.
                </p>
              )}
            </div>
          </Panel>

          {groupId && weekly && (
            <Panel
              title={weekly.group.name}
              subtitle={`Week of ${format(new Date(weekly.weekly.weekStart), "MMM d, yyyy")} · by course & hour`}
            >
              <div className="mb-4 flex items-center justify-between">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWeekStart((d) => subWeeks(d, 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm font-medium">{format(weekStart, "MMMM yyyy")}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWeekStart((d) => addWeeks(d, 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              {sessions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No timetable slots for this class yet. Add the weekly schedule under Grades &amp;
                  groups, or teachers can mark attendance by course and slots will appear here.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="sticky left-0 z-10 bg-card py-2 pr-3" rowSpan={2}>
                          Student
                        </th>
                        {daysWithSessions.map((day) =>
                          day.sessions.length > 0 ? (
                            <th
                              key={day.key}
                              colSpan={day.sessions.length}
                              className="border-l border-border/60 px-1 py-2 text-center text-xs font-semibold"
                            >
                              {day.label}
                            </th>
                          ) : null,
                        )}
                      </tr>
                      <tr className="border-b text-left text-muted-foreground">
                        {daysWithSessions.flatMap((day) =>
                          day.sessions.map((sess) => (
                            <th
                              key={sess.key}
                              className="min-w-[72px] border-l border-border/40 px-1 py-2 text-center align-bottom"
                            >
                              <div className="text-[10px] font-medium text-foreground">
                                {sess.label}
                              </div>
                              <div className="mt-0.5 line-clamp-2 text-[10px] leading-tight">
                                {sess.course}
                              </div>
                            </th>
                          )),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {weekly.weekly.rows.map((row) => (
                        <tr key={row.studentId} className="border-b border-border/50">
                          <td className="sticky left-0 z-10 bg-card py-2 pr-3 font-medium">
                            {row.studentName}
                          </td>
                          {sessions.map((sess) => {
                            const cell = row.sessions?.[sess.key] ?? null;
                            return (
                              <td
                                key={sess.key}
                                className="border-l border-border/30 px-1 py-2 text-center"
                              >
                                <span
                                  className={cn(
                                    "inline-block min-w-[52px] rounded px-1 py-0.5 text-[10px] capitalize",
                                    statusColor(cell?.status ?? null),
                                  )}
                                  title={
                                    cell
                                      ? [cell.course ?? sess.course, cell.note]
                                          .filter(Boolean)
                                          .join(" — ")
                                      : undefined
                                  }
                                >
                                  {cell?.status ?? "—"}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="mt-3 text-xs text-muted-foreground">
                Each column is one scheduled course (time from the class timetable). Teachers mark
                attendance per course; absent or late cells can be justified when a student request
                is approved.
              </p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
