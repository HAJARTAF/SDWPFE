import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, BarChart3, BookOpen, Calendar, ClipboardList, Users } from "lucide-react";
import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, type AdminGroupDashboard } from "@/lib/api";
import { cn } from "@/lib/utils";

export function AdminGroupDashboard({
  workspaceId,
  groupId,
  sector,
  hideAssignments,
}: {
  workspaceId?: string;
  groupId?: string;
  sector: string;
  /** Department head does not manage assignment workflows */
  hideAssignments?: boolean;
}) {
  const [data, setData] = useState<AdminGroupDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"students" | "attendance" | "exams" | "assignments" | "schedule">(
    "students",
  );

  const load = useCallback(async () => {
    if (!workspaceId || !groupId) return;
    setLoading(true);
    try {
      const res = await api.adminEducation.groupDetail(workspaceId, groupId);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [workspaceId, groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (hideAssignments && tab === "assignments") setTab("students");
  }, [hideAssignments, tab]);

  if (!groupId) {
    return (
      <p className="text-sm text-muted-foreground">
        Select a group from <strong>Grades & groups</strong> to open its dashboard.
      </p>
    );
  }

  if (loading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading group dashboard…</p>;
  }

  if (!data) {
    return <p className="text-sm text-destructive">Could not load group.</p>;
  }

  const tabs = [
    { id: "students" as const, label: "Students", icon: Users },
    { id: "attendance" as const, label: "Attendance", icon: BarChart3 },
    { id: "exams" as const, label: "Exams & grades", icon: BookOpen },
    ...(hideAssignments
      ? []
      : [{ id: "assignments" as const, label: "Assignments", icon: ClipboardList }]),
    { id: "schedule" as const, label: "Schedule", icon: Calendar },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={{ view: "grades-groups", ws: workspaceId }}
          >
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{data.group.name}</h1>
          <p className="text-sm text-muted-foreground">
            Class dashboard · {data.students.length} students · {data.teachers.length} teachers
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors",
              tab === t.id
                ? "bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            <t.icon className="h-4 w-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "students" && (
        <Panel title="Students" subtitle="Roster with performance indicators">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Attendance</th>
                  <th className="py-2">Avg grade</th>
                </tr>
              </thead>
              <tbody>
                {data.students.map((s) => (
                  <tr key={s.userId} className="border-b border-border/60">
                    <td className="py-2 pr-4 font-medium">{s.name}</td>
                    <td className="py-2 pr-4 text-muted-foreground">{s.email}</td>
                    <td className="py-2 pr-4">
                      {s.attendanceRate != null ? `${s.attendanceRate}%` : "—"}
                    </td>
                    <td className="py-2">{s.averageGrade != null ? `${s.averageGrade}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === "attendance" && (
        <Panel
          title="Attendance"
          subtitle={`${data.attendance.summary.rate}% rate · P ${data.attendance.summary.present ?? 0} · A ${data.attendance.summary.absences ?? 0} · L ${data.attendance.summary.late ?? 0} · J ${data.attendance.summary.justified ?? 0}`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Course</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {(
                  data.attendance.records as Array<{
                    id?: string;
                    date: string;
                    course: string;
                    status: string;
                    displayStatus?: string;
                    studentId: string;
                    studentName?: string;
                    justified?: boolean;
                  }>
                ).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-muted-foreground">
                      No attendance marked yet. Teachers record present / absent / late / justified
                      in their Attendance view.
                    </td>
                  </tr>
                ) : (
                  (
                    data.attendance.records as Array<{
                      id?: string;
                      date: string;
                      course: string;
                      status: string;
                      displayStatus?: string;
                      studentId: string;
                      studentName?: string;
                    }>
                  )
                    .slice(0, 80)
                    .map((r, i) => (
                      <tr key={r.id ?? i} className="border-b border-border/50">
                        <td className="py-2 pr-3 font-medium">{r.studentName ?? r.studentId}</td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {format(new Date(r.date), "MMM d, yyyy")}
                        </td>
                        <td className="py-2 pr-3">{r.course}</td>
                        <td className="py-2 capitalize">
                          {r.displayStatus === "justified" || r.status === "excused"
                            ? "Justified"
                            : r.status}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === "exams" && (
        <Panel title="Exams" subtitle={`${data.exams.length} scheduled`}>
          <ul className="space-y-2">
            {(
              data.exams as Array<{
                id: string;
                title: string;
                subject: string;
                scheduledAt: string;
              }>
            ).map((e) => (
              <li key={e.id} className="rounded-lg border border-border/60 px-3 py-2 text-sm">
                <p className="font-medium">{e.title}</p>
                <p className="text-xs text-muted-foreground">
                  {e.subject} · {format(new Date(e.scheduledAt), "PPp")}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {tab === "assignments" && (
        <Panel title="Assignments" subtitle="Submission rates">
          <ul className="space-y-2">
            {data.assignments.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-sm"
              >
                <span>
                  {a.title} <span className="text-muted-foreground">({a.course})</span>
                </span>
                <Badge>{a.rate}% submitted</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {tab === "schedule" && (
        <Panel title="Official timetable" subtitle="Weekly class schedule (department-managed)">
          {(
            data.group.schedule as Array<{
              day: string;
              subject?: string;
              startTime?: string;
              endTime?: string;
              courseType?: string;
              professorName?: string;
              room?: string;
            }>
          )?.length ? (
            <ul className="space-y-2">
              {data.group.schedule.map((s, i) => (
                <li key={i} className="rounded border border-border/60 px-3 py-2 text-sm">
                  <span className="font-medium uppercase text-xs text-muted-foreground">
                    {s.day}
                  </span>{" "}
                  <span className="font-medium">{s.subject}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {s.startTime}–{s.endTime}
                    {s.courseType ? ` · ${s.courseType}` : ""}
                    {s.professorName ? ` · ${s.professorName}` : ""}
                    {s.room ? ` · ${s.room}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No weekly timetable yet.</p>
          )}
          {workspaceId && groupId ? (
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "calendar", ws: workspaceId, groupId }}
              className="mt-4 inline-block text-sm text-[var(--sector-primary)] underline"
            >
              Edit full timetable
            </Link>
          ) : null}
          <p className="mt-4 text-xs text-muted-foreground">Events calendar</p>
          <ul className="mt-2 space-y-2">
            {(
              data.events as Array<{ id: string; title: string; startAt: string; course?: string }>
            ).map((e) => (
              <li key={e.id} className="text-sm">
                <span className="font-medium">{e.title}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {format(new Date(e.startAt), "EEE MMM d h:mm a")}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
