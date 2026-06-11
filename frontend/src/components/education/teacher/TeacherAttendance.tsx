import { useEffect, useMemo, useState } from "react";
import { addDays, format, isSameDay, startOfDay } from "date-fns";
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { notify } from "@/lib/feedback";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import {
  countMarkedForSession,
  expandAttendanceSessions,
  sessionDateKey,
  type AttendanceSessionInstance,
} from "@/modules/education/teacher/attendanceSessions";
import {
  attendanceStatusClass,
  attendanceStatusLabel,
} from "@/modules/education/admin/attendanceLabels";
import { api, type StudentTimetableSlot } from "@/lib/api";
import { cn } from "@/lib/utils";

type Row = {
  studentId: string;
  studentName: string;
  status: "present" | "absent" | "late" | "excused" | "";
  note: string;
};

function workspaceIdFromSlot(slot: StudentTimetableSlot) {
  const match = String(slot.id ?? "").match(/^([a-f0-9]{24})-/i);
  return match?.[1] ?? undefined;
}

function sessionPayload(slot: AttendanceSessionInstance) {
  const workspaceId = workspaceIdFromSlot(slot);
  return {
    id: slot.id,
    title: slot.title ?? slot.subject,
    subject: slot.subject,
    classId: workspaceId ?? null,
    groupId: workspaceId ?? null,
    startTime: slot.startTime,
    endTime: slot.endTime,
  };
}

function studentNameForRecord(
  rec: { studentId?: string; studentName?: string },
  names: Record<string, string>,
) {
  if (rec.studentName?.trim()) return rec.studentName;
  if (rec.studentId) return names[String(rec.studentId)] ?? "Student";
  return "Student";
}

export function TeacherAttendance({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, isOffline, refresh } = useTeacherEducation(workspaceId);
  const attendanceRecords = useMemo(() => hub.attendance?.records ?? [], [hub.attendance?.records]);

  const studentNames = useMemo(
    () => Object.fromEntries(hub.students.map((s) => [String(s.id), s.name])),
    [hub.students],
  );

  const sessions = useMemo(
    () => expandAttendanceSessions(hub.timetable?.slots ?? [], attendanceRecords),
    [hub.timetable?.slots, attendanceRecords],
  );

  const [selectedDay, setSelectedDay] = useState(() => startOfDay(new Date()));
  const [selectedKey, setSelectedKey] = useState("");
  const selected = sessions.find((s) => s.instanceKey === selectedKey) ?? null;

  const sessionsForDay = useMemo(
    () =>
      sessions
        .filter((s) => isSameDay(s.occurrenceDate, selectedDay))
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [sessions, selectedDay],
  );
  const [roster, setRoster] = useState<Row[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRoster([]);
    if (!selected || !workspaceId || isOffline) return;
    let cancelled = false;
    setLoadingRoster(true);
    const session = sessionPayload(selected);
    api.teacherEducation
      .attendanceRoster(workspaceId, {
        date: selected.occurrenceDate.toISOString(),
        course: selected.subject,
        sessionId: selected.id,
        classId: session.classId ?? undefined,
        groupId: session.groupId ?? undefined,
      })
      .then((res) => {
        if (cancelled) return;
        setRoster(
          res.roster.map((r) => ({
            studentId: r.studentId,
            studentName: r.studentName,
            status: (r.status as Row["status"]) ?? "",
            note: r.note ?? "",
          })),
        );
      })
      .catch((err) => {
        notify.apiError(err, "Could not load the session roster.", {
          id: "attendance-roster-error",
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingRoster(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, workspaceId, isOffline]);

  function openSession(instanceKey: string) {
    const session = sessions.find((s) => s.instanceKey === instanceKey);
    if (session) setSelectedDay(startOfDay(session.occurrenceDate));
    setSelectedKey(instanceKey);
  }

  function setRow(i: number, patch: Partial<Row>) {
    setRoster((prev) => prev.map((row, index) => (index === i ? { ...row, ...patch } : row)));
  }

  async function saveRoster() {
    if (!workspaceId || !selected) return;
    const entries = roster.filter((r) => r.status);
    if (!entries.length) {
      notify.warning("Mark at least one student before saving attendance.", {
        id: "attendance-validation",
      });
      return;
    }
    setSaving(true);
    try {
      await api.teacherEducation.bulkAttendance(workspaceId, {
        date: selected.occurrenceDate.toISOString(),
        course: selected.subject,
        session: sessionPayload(selected),
        entries: entries.map((r) => ({
          studentId: r.studentId,
          status: r.status,
          note: r.note,
        })),
      });
      await refresh();
      notify.success("Attendance saved", { id: "attendance-save" });
    } catch (err) {
      notify.apiError(err, "Error while saving attendance.", { id: "attendance-save-error" });
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading attendance...</p>;
  }

  if (!selected) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Attendance by session</h1>
          <p className="text-sm text-muted-foreground">
            Choose a day, pick a session from the table, then mark absences for each student.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Previous day"
            onClick={() => setSelectedDay((d) => addDays(d, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Input
            type="date"
            className="w-[180px]"
            value={sessionDateKey(selectedDay)}
            onChange={(e) => {
              const next = startOfDay(new Date(e.target.value));
              if (!Number.isNaN(next.getTime())) setSelectedDay(next);
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Next day"
            onClick={() => setSelectedDay((d) => addDays(d, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSelectedDay(startOfDay(new Date()))}
          >
            Today
          </Button>
          <span className="text-sm text-muted-foreground">
            {format(selectedDay, "EEEE, MMMM d, yyyy")}
          </span>
        </div>

        <Panel
          title="Sessions"
          subtitle={`${sessionsForDay.length} session(s) on this day`}
        >
          {sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No timetable sessions are available for attendance.
            </p>
          ) : sessionsForDay.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No sessions on this day. Choose another date or check your class timetable.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-4">Time</th>
                    <th className="pb-2 pr-4">Session</th>
                    <th className="pb-2 pr-4">Group</th>
                    <th className="pb-2 pr-4">Marked</th>
                    <th className="pb-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sessionsForDay.map((session) => {
                    const marked = countMarkedForSession(
                      attendanceRecords,
                      session.id,
                      session.occurrenceDate,
                    );
                    return (
                      <tr
                        key={session.instanceKey}
                        className="border-b border-border/50 hover:bg-muted/30"
                      >
                        <td className="py-3 pr-4 whitespace-nowrap text-muted-foreground">
                          {session.startTime}–{session.endTime}
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-medium">{session.title ?? session.subject}</p>
                          <p className="text-xs text-muted-foreground">{session.subject}</p>
                        </td>
                        <td className="py-3 pr-4 text-muted-foreground">
                          {session.className ?? "—"}
                        </td>
                        <td className="py-3 pr-4">
                          {marked > 0 ? (
                            <Badge variant="outline" className="text-[10px]">
                              {marked} marked
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">Not marked</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            disabled={isOffline}
                            onClick={() => openSession(session.instanceKey)}
                          >
                            Mark attendance
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Recent attendance" subtitle="Per-student records">
          {attendanceRecords.length === 0 ? (
            <p className="text-sm text-muted-foreground">No attendance records yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-4">Student</th>
                    <th className="pb-2 pr-4">Session</th>
                    <th className="pb-2 pr-4">Date</th>
                    <th className="pb-2 pr-4">Time</th>
                    <th className="pb-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceRecords.slice(0, 40).map((rec, i) => {
                    const instanceKey =
                      rec.sessionId && rec.date
                        ? `${rec.sessionId}::${format(new Date(rec.date), "yyyy-MM-dd")}`
                        : null;
                    return (
                      <tr
                        key={rec.id ?? i}
                        className={cn(
                          "border-b border-border/50",
                          instanceKey && sessions.some((s) => s.instanceKey === instanceKey)
                            ? "cursor-pointer hover:bg-muted/40"
                            : "",
                        )}
                        onClick={() => {
                          if (instanceKey && sessions.some((s) => s.instanceKey === instanceKey)) {
                            openSession(instanceKey);
                          }
                        }}
                      >
                        <td className="py-2 pr-4 font-medium">
                          {studentNameForRecord(rec, studentNames)}
                        </td>
                        <td className="py-2 pr-4">{rec.sessionTitle ?? rec.course}</td>
                        <td className="py-2 pr-4 text-muted-foreground">
                          {format(new Date(rec.date), "MMM d, yyyy")}
                        </td>
                        <td className="py-2 pr-4 text-muted-foreground">
                          {rec.startTime && rec.endTime
                            ? `${rec.startTime}–${rec.endTime}`
                            : (rec.startTime ?? "—")}
                        </td>
                        <td className="py-2">
                          <span
                            className={cn(
                              "inline-block rounded px-1.5 py-0.5 text-[10px] font-medium capitalize",
                              attendanceStatusClass(rec.status),
                            )}
                          >
                            {attendanceStatusLabel({
                              status: rec.status,
                              displayStatus: rec.status === "excused" ? "justified" : rec.status,
                            })}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    );
  }

  const markedCount = roster.filter((r) => r.status).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {selected.title ?? selected.subject}
          </h1>
          <p className="text-sm text-muted-foreground">
            {selected.className ? `${selected.className} · ` : ""}
            {format(selected.occurrenceDate, "EEEE, MMM d")} · {selected.startTime}–
            {selected.endTime}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setSelectedKey("")}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to {format(selected.occurrenceDate, "MMM d")}
        </Button>
      </div>

      <Panel
        title="Student roster"
        subtitle={
          loadingRoster
            ? "Loading students…"
            : `${roster.length} student(s) · ${markedCount} marked`
        }
      >
        {loadingRoster ? (
          <p className="text-sm text-muted-foreground">Loading roster...</p>
        ) : roster.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No students enrolled in this class. Add students under People, then return here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-4">Student</th>
                  <th className="pb-2 pr-2">Present</th>
                  <th className="pb-2 pr-2">Absent</th>
                  <th className="pb-2 pr-2">Late</th>
                  <th className="pb-2 pr-2">Excused</th>
                  <th className="pb-2">Note</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((row, i) => (
                  <tr key={row.studentId} className="border-b border-border/50">
                    <td className="py-2 pr-4 font-medium">
                      <span className="inline-flex items-center gap-2">
                        <Users className="h-3.5 w-3.5 text-muted-foreground" />
                        {row.studentName}
                      </span>
                    </td>
                    {(["present", "absent", "late", "excused"] as const).map((status) => (
                      <td key={status} className="py-2 pr-2">
                        <input
                          type="radio"
                          name={`attendance-${row.studentId}`}
                          checked={row.status === status}
                          onChange={() => setRow(i, { status })}
                          className="accent-[var(--sector-primary)]"
                          aria-label={`${row.studentName} — ${status}`}
                        />
                      </td>
                    ))}
                    <td className="py-2">
                      <Input
                        className="h-8"
                        value={row.note}
                        onChange={(event) => setRow(i, { note: event.target.value })}
                        placeholder="Optional"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <Button
            onClick={() => void saveRoster()}
            disabled={saving || loadingRoster || !roster.length}
          >
            <CheckCircle2 className="mr-2 h-4 w-4" />
            {saving ? "Saving..." : "Save attendance"}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
