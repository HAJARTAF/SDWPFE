import { useCallback, useEffect, useMemo, useState } from "react";
import { format, addWeeks, subWeeks } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  api,
  type AdminAttendanceGradeTree,
  type AdminAttendanceSessionColumn,
  type AdminWeeklyAttendance,
} from "@/lib/api";
import {
  attendanceStatusClass,
  attendanceStatusLabel,
} from "@/modules/education/admin/attendanceLabels";
import { cn } from "@/lib/utils";

type AttendanceCell = NonNullable<
  NonNullable<AdminWeeklyAttendance["weekly"]["rows"][number]["sessions"]>[string]
>;

function StatusBadge({ cell }: { cell: AttendanceCell | null }) {
  if (!cell?.status) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <span
      className={cn(
        "inline-block min-w-[64px] rounded px-1.5 py-0.5 text-[10px] font-medium",
        attendanceStatusClass(cell.status),
      )}
      title={[cell.course, cell.note].filter(Boolean).join(" — ") || undefined}
    >
      {attendanceStatusLabel(cell)}
    </span>
  );
}

type WeeklyRow = AdminWeeklyAttendance["weekly"]["rows"][number];

function WeekSummary({ summary }: { summary: WeeklyRow["summary"] }) {
  if (!summary) return null;
  return (
    <div className="flex flex-wrap gap-1 text-[10px]">
      {summary.present > 0 && (
        <Badge variant="outline" className="border-emerald-500/40 text-emerald-700">
          P {summary.present}
        </Badge>
      )}
      {summary.absent > 0 && (
        <Badge variant="outline" className="border-rose-500/40 text-rose-700">
          A {summary.absent}
        </Badge>
      )}
      {summary.late > 0 && (
        <Badge variant="outline" className="border-amber-500/40 text-amber-700">
          L {summary.late}
        </Badge>
      )}
      {summary.justified > 0 && (
        <Badge variant="outline" className="border-blue-500/40 text-blue-700">
          J {summary.justified}
        </Badge>
      )}
    </div>
  );
}

export function AdminAttendanceGrades({ workspaceId }: { workspaceId?: string }) {
  const [tree, setTree] = useState<AdminAttendanceGradeTree | null>(null);
  const [gradeId, setGradeId] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState(new Date());
  const [weekly, setWeekly] = useState<AdminWeeklyAttendance | null>(null);
  const [loadingWeekly, setLoadingWeekly] = useState(false);

  useEffect(() => {
    if (!workspaceId) return;
    api.adminEducation
      .attendanceGrades(workspaceId)
      .then(setTree)
      .catch(() => setTree(null));
  }, [workspaceId]);

  const loadWeekly = useCallback(async () => {
    if (!workspaceId || !groupId) {
      setWeekly(null);
      return;
    }
    setLoadingWeekly(true);
    try {
      const data = await api.adminEducation.attendanceWeekly(
        workspaceId,
        groupId,
        weekStart.toISOString(),
      );
      setWeekly(data);
    } catch {
      setWeekly(null);
    } finally {
      setLoadingWeekly(false);
    }
  }, [workspaceId, groupId, weekStart]);

  useEffect(() => {
    void loadWeekly();
  }, [loadWeekly]);

  const selectedGrade = tree?.grades.find((g) => g.id === gradeId);
  const groups = useMemo(
    () => selectedGrade?.groups ?? tree?.unassignedGroups ?? [],
    [selectedGrade, tree?.unassignedGroups],
  );
  const sessions: AdminAttendanceSessionColumn[] = weekly?.weekly.sessions ?? [];
  const weekSummary = weekly?.weekly.summary;

  useEffect(() => {
    if (!gradeId && tree?.grades.length) {
      setGradeId(tree.grades[0].id);
    }
  }, [tree, gradeId]);

  useEffect(() => {
    if (gradeId && groups.length && !groupId) {
      setGroupId(groups[0].id);
    }
  }, [gradeId, groups, groupId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Attendance</h1>
        <p className="text-sm text-muted-foreground">
          Per course session — teachers mark each class slot (not one status per day). Columns match
          the class timetable.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <span className={cn("rounded px-2 py-1", attendanceStatusClass("present"))}>Present</span>
        <span className={cn("rounded px-2 py-1", attendanceStatusClass("absent"))}>Absent</span>
        <span className={cn("rounded px-2 py-1", attendanceStatusClass("late"))}>Late</span>
        <span className={cn("rounded px-2 py-1", attendanceStatusClass("excused"))}>
          Justified absence
        </span>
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

          {groupId && (
            <Panel
              title={weekly?.group.name ?? "Class"}
              subtitle={
                weekly
                  ? `Week of ${format(new Date(weekly.weekly.weekStart), "MMM d, yyyy")} · synced with teacher roll call`
                  : "Select a class"
              }
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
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
                {weekSummary && (
                  <p className="text-xs text-muted-foreground">
                    Week totals: {weekSummary.present ?? 0} present · {weekSummary.absences ?? 0}{" "}
                    absent · {weekSummary.late ?? 0} late · {weekSummary.justified ?? 0} justified
                  </p>
                )}
              </div>

              {loadingWeekly ? (
                <p className="text-sm text-muted-foreground">Loading attendance…</p>
              ) : !weekly ? (
                <p className="text-sm text-muted-foreground">Could not load attendance.</p>
              ) : weekly.weekly.rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No students in this class. Enroll students under Grades &amp; groups.
                </p>
              ) : sessions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No course sessions for this week. Add a class timetable under{" "}
                  <strong>Timetable management</strong> so each course slot appears here for
                  attendance tracking.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="sticky left-0 z-10 min-w-[120px] bg-card py-2 pr-3">
                          Student
                        </th>
                        <th className="min-w-[88px] border-l border-border/60 px-2 py-2 text-center text-xs">
                          Week summary
                        </th>
                        {sessions.map((sess) => (
                          <th
                            key={sess.key}
                            className="min-w-[88px] border-l border-border/40 px-1 py-2 text-center align-bottom"
                          >
                            <div className="text-[10px] font-semibold text-foreground">
                              {sess.dayLabel}
                            </div>
                            <div className="mt-0.5 text-[10px] font-medium text-foreground">
                              {sess.label}
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-[10px] leading-tight text-muted-foreground">
                              {sess.course}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {weekly.weekly.rows.map((row) => (
                        <tr key={row.studentId} className="border-b border-border/50">
                          <td className="sticky left-0 z-10 bg-card py-2 pr-3 font-medium">
                            {row.studentName}
                          </td>
                          <td className="border-l border-border/30 px-2 py-2 text-center align-top">
                            <WeekSummary summary={row.summary} />
                          </td>
                          {sessions.map((sess) => {
                            const cell = row.sessions?.[sess.key] ?? null;
                            return (
                              <td
                                key={sess.key}
                                className="border-l border-border/30 px-1 py-2 text-center"
                              >
                                <StatusBadge cell={cell} />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
