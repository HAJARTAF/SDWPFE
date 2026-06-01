import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import { api, ApiClientError } from "@/lib/api";
import { CourseSelect } from "./CourseSelect";

type Row = {
  studentId: string;
  studentName: string;
  status: "present" | "absent" | "late" | "" | null;
  note: string;
  justified: boolean;
};

export function TeacherAttendance({ workspaceId }: { workspaceId?: string }) {
  const { hub, teachingCourses, isLoading, isOffline, refresh } = useTeacherEducation(workspaceId);
  const { records } = hub.attendance;
  const studentMap = Object.fromEntries(hub.students.map((s) => [s.id, s.name]));
  const defaultCourse = teachingCourses[0] ?? "";

  const [dateStr, setDateStr] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [course, setCourse] = useState(defaultCourse);

  useEffect(() => {
    if (!teachingCourses.includes(course)) setCourse(defaultCourse);
  }, [course, defaultCourse, teachingCourses]);
  const [roster, setRoster] = useState<Row[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rosterError, setRosterError] = useState<string | null>(null);

  const hubRows = useCallback(
    (): Row[] =>
      hub.students.map((s) => ({
        studentId: s.id,
        studentName: s.name,
        status: "",
        note: "",
        justified: false,
      })),
    [hub.students],
  );

  const loadRoster = useCallback(async () => {
    if (!workspaceId || isOffline) {
      setRosterError(null);
      setRoster(hubRows());
      return;
    }
    setLoadingRoster(true);
    setRosterError(null);
    try {
      const iso = new Date(`${dateStr}T12:00:00`).toISOString();
      const res = await api.teacherEducation.attendanceRoster(workspaceId, { date: iso, course });
      const rows =
        res.roster.length > 0
          ? res.roster.map((r) => ({
              studentId: r.studentId,
              studentName: r.studentName,
              status: (r.status as Row["status"]) ?? "",
              note: r.note ?? "",
              justified: r.justified ?? false,
            }))
          : hubRows();
      setRoster(rows);
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : "Could not load the attendance roster.";
      setRosterError(msg);
      setRoster(hubRows());
    } finally {
      setLoadingRoster(false);
    }
  }, [workspaceId, isOffline, dateStr, course, hubRows]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  async function saveRoster() {
    if (!workspaceId || isOffline) return;
    setSaving(true);
    try {
      const entries = roster
        .filter((r) => r.status)
        .map((r) => ({
          studentId: r.studentId,
          status: r.status as string,
          note: r.note,
          justified: r.status === "absent" ? r.justified : false,
        }));
      await api.teacherEducation.bulkAttendance(workspaceId, {
        date: new Date(`${dateStr}T12:00:00`).toISOString(),
        course,
        entries,
      });
      await refresh();
      await loadRoster();
    } finally {
      setSaving(false);
    }
  }

  function setRow(i: number, patch: Partial<Row>) {
    setRoster((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading attendance…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Attendance</h1>
        <p className="text-sm text-muted-foreground">
          Mark present, absent, or late for each student
        </p>
      </div>

      <Panel title="Roll call" subtitle="Pick date and course, then mark each student">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div>
            <label className="text-xs text-muted-foreground">Date</label>
            <Input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="mt-1 w-[160px]"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Course</label>
            <div className="mt-1 w-[220px]">
              <CourseSelect
                courses={teachingCourses}
                value={course}
                onChange={setCourse}
                disabled={isOffline}
              />
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadRoster()}
            disabled={loadingRoster}
          >
            Reload
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void saveRoster()}
            disabled={isOffline || saving}
          >
            {saving ? "Saving…" : "Save attendance"}
          </Button>
        </div>

        {rosterError ? (
          <p className="mb-3 text-sm text-amber-700 dark:text-amber-400">{rosterError}</p>
        ) : null}

        {loadingRoster ? (
          <p className="text-sm text-muted-foreground">Loading roster…</p>
        ) : roster.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">No students in this workspace</p>
            <p className="mt-2 max-w-md mx-auto">
              Students must be enrolled in a <strong>class or group</strong> under this workspace
              (Admin → People). Then open that class from the workspace switcher, or add students to
              a child group here.
            </p>
            <p className="mt-2">
              Students on the roster: <strong>{hub.students.length}</strong>
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-4">Student</th>
                  <th className="pb-2 pr-2">Present</th>
                  <th className="pb-2 pr-2">Absent</th>
                  <th className="pb-2 pr-2">Late</th>
                  <th className="pb-2 pr-2">Justified</th>
                  <th className="pb-2">Note</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((r, i) => (
                  <tr key={r.studentId} className="border-b border-border/50">
                    <td className="py-2 pr-4 font-medium">{r.studentName}</td>
                    {(["present", "absent", "late"] as const).map((st) => (
                      <td key={st} className="py-2 pr-2">
                        <input
                          type="radio"
                          name={`att-${r.studentId}`}
                          checked={r.status === st}
                          onChange={() =>
                            setRow(i, {
                              status: st,
                              justified: st !== "absent" ? false : r.justified,
                            })
                          }
                          className="accent-[var(--sector-primary)]"
                        />
                      </td>
                    ))}
                    <td className="py-2 pr-2">
                      <input
                        type="checkbox"
                        disabled={r.status !== "absent"}
                        checked={r.justified}
                        onChange={(e) => setRow(i, { justified: e.target.checked })}
                      />
                    </td>
                    <td className="py-2">
                      <Input
                        className="h-8"
                        value={r.note}
                        onChange={(e) => setRow(i, { note: e.target.value })}
                        placeholder="Optional"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Recent log" subtitle="Historical records">
        {records.length === 0 ? (
          <p className="text-sm text-muted-foreground">No records yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-4">Student</th>
                  <th className="pb-2 pr-4">Date</th>
                  <th className="pb-2 pr-4">Course</th>
                  <th className="pb-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {records.map((rec, i) => (
                  <tr key={rec.id ?? i} className="border-b border-border/50">
                    <td className="py-2 pr-4">{studentMap[rec.studentId] ?? rec.studentId}</td>
                    <td className="py-2 pr-4 text-muted-foreground">
                      {format(new Date(rec.date), "MMM d, yyyy")}
                    </td>
                    <td className="py-2 pr-4">{rec.course}</td>
                    <td className="py-2 capitalize">{rec.status}</td>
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
