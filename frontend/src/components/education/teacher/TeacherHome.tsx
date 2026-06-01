import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  ClipboardCheck,
  ClipboardList,
  FileText,
  GraduationCap,
  Megaphone,
  MessageSquare,
  Send,
  Users,
} from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import { SESSION_LABELS } from "@/modules/education/student/timetableUtils";
import { cn } from "@/lib/utils";
import { TeacherEducationBanner } from "./TeacherEducationBanner";

export function TeacherHome({ workspaceId, sector }: { workspaceId?: string; sector: string }) {
  const { hub, teachingCourses, isLoading, isOffline, isEmpty } = useTeacherEducation(workspaceId);
  const {
    stats,
    todayClasses = [],
    upcomingExams,
    pendingAssignments,
    recentAnnouncements,
    assignmentAnalytics,
    submissionsToReview = [],
    notifications = [],
    gradeWorkflow,
  } = hub;

  const quickActions = [
    { label: "Mark attendance", icon: ClipboardCheck, view: "attendance" },
    { label: "Assignments", icon: ClipboardList, view: "assignments" },
    { label: "Enter grades", icon: GraduationCap, view: "exams" },
    { label: "Announcement", icon: Megaphone, view: "announcements" },
    { label: "Timetable", icon: Calendar, view: "timetable" },
    { label: "Messages", icon: MessageSquare, view: "messages" },
  ];

  const statCards = [
    { label: "Students", value: String(stats.studentsCount), icon: Users, view: "students" },
    {
      label: "Submissions to review",
      value: String(stats.pendingSubmissions),
      icon: ClipboardList,
      view: "assignments",
    },
    {
      label: "Grades pending approval",
      value: String(stats.gradesPendingValidation ?? 0),
      icon: GraduationCap,
      view: "exams",
    },
    {
      label: "Class attendance",
      value: stats.classAttendanceRate != null ? `${stats.classAttendanceRate}%` : "—",
      icon: BarChart3,
      view: "attendance",
    },
    { label: "Upcoming exams", value: String(stats.upcomingExams), icon: BookOpen, view: "exams" },
  ];

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading teaching hub…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Teaching hub</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {teachingCourses.length
            ? `Courses: ${teachingCourses.join(", ")} — synchronized with students, parents, and administration.`
            : "Your class workspace — attendance, grades, assignments, and communication."}
        </p>
        {hub.meta?.className && (
          <p className="text-xs text-muted-foreground">Class: {hub.meta.className}</p>
        )}
      </div>

      {isOffline && <TeacherEducationBanner variant="offline" />}
      {isEmpty && !isOffline && <TeacherEducationBanner variant="empty" />}

      <div className="flex flex-wrap gap-2">
        {quickActions.map((a) => {
          const Icon = a.icon;
          return (
            <Button key={a.view} variant="outline" size="sm" asChild>
              <Link
                to="/dashboard/$sector"
                params={{ sector }}
                search={{ view: a.view, ws: workspaceId }}
              >
                <Icon className="mr-1.5 h-3.5 w-3.5" />
                {a.label}
              </Link>
            </Button>
          );
        })}
      </div>

      {(stats.unreadNotifications ?? 0) > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-[var(--sector-primary)]/30 bg-[var(--sector-glow)] px-4 py-3 text-sm">
          <Bell className="h-4 w-4 shrink-0" />
          <span>{stats.unreadNotifications} notification(s)</span>
        </div>
      )}

      {gradeWorkflow && gradeWorkflow.pending > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          {gradeWorkflow.pending} grade(s) awaiting administration validation before students can
          see them.
        </div>
      )}

      {stats.absenceAlerts > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{stats.absenceAlerts} absence record(s) need review.</span>
          <Button variant="ghost" size="sm" className="ml-auto" asChild>
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "attendance", ws: workspaceId }}
            >
              Review
            </Link>
          </Button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {statCards.map((s, i) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.label}
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: s.view, ws: workspaceId }}
              className={cn(
                "rounded-xl border border-border bg-card p-4 transition-all hover:border-[var(--sector-primary)]/40 hover:shadow-md",
              )}
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <span
                className="flex h-9 w-9 items-center justify-center rounded-lg"
                style={{ background: "var(--sector-glow)", color: "var(--sector-primary)" }}
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="mt-3 text-2xl font-semibold">{s.value}</div>
              <div className="text-xs text-muted-foreground">{s.label}</div>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Today's classes" subtitle="From administration timetable">
          {todayClasses.length === 0 ? (
            <p className="text-sm text-muted-foreground">No classes scheduled today.</p>
          ) : (
            <ul className="space-y-2">
              {todayClasses.map((c) => (
                <li
                  key={c.id}
                  className="rounded-lg border p-3"
                  style={{ borderLeftWidth: 4, borderLeftColor: c.color }}
                >
                  <p className="text-sm font-medium">{c.title ?? c.subject}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.startTime}–{c.endTime}
                    {c.room ? ` · ${c.room}` : ""}
                    {" · "}
                    {c.sessionTypeLabel ?? SESSION_LABELS[c.sessionType ?? "cours"]}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" size="sm" className="mt-3" asChild>
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "timetable", ws: workspaceId }}
            >
              Full timetable
            </Link>
          </Button>
        </Panel>

        <Panel title="Submissions to review" subtitle="Student work awaiting feedback">
          {submissionsToReview.length === 0 ? (
            <p className="text-sm text-muted-foreground">No new submissions.</p>
          ) : (
            <ul className="space-y-2">
              {submissionsToReview.slice(0, 5).map((s) => (
                <li key={String(s._id ?? s.id)} className="text-sm">
                  Submission received — review in assignments
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" size="sm" className="mt-3" asChild>
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "assignments", ws: workspaceId }}
            >
              <FileText className="mr-1.5 h-3.5 w-3.5" />
              All assignments
            </Link>
          </Button>
        </Panel>

        <Panel title="Upcoming exams">
          {upcomingExams.length === 0 ? (
            <p className="text-sm text-muted-foreground">No exams scheduled.</p>
          ) : (
            <ul className="space-y-2">
              {upcomingExams.map((ex) => (
                <li key={ex.id} className="flex justify-between rounded-lg border p-3 text-sm">
                  <span>{ex.title}</span>
                  <Badge variant="outline">{format(new Date(ex.scheduledAt), "MMM d")}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Recent announcements">
          {recentAnnouncements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No announcements yet.</p>
          ) : (
            <ul className="space-y-2">
              {recentAnnouncements.map((a) => (
                <li key={a.id} className="rounded-lg border p-3 text-sm">
                  <p className="font-medium">{a.title}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{a.content}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Assignment progress">
        {assignmentAnalytics.length === 0 ? (
          <p className="text-sm text-muted-foreground">No assignments yet.</p>
        ) : (
          <ul className="space-y-3">
            {assignmentAnalytics.map((a) => (
              <li key={a.classAssignmentId}>
                <div className="flex justify-between text-sm">
                  <span>{a.title}</span>
                  <span>
                    {a.submitted}/{a.total}
                  </span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-[var(--sector-primary)]"
                    style={{ width: `${a.rate}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {notifications.length > 0 && (
        <Panel title="Notifications">
          <ul className="space-y-2">
            {notifications.slice(0, 5).map((n) => (
              <li key={n.id} className="text-sm">
                <span className="font-medium">{n.title}</span>
                {n.body && <span className="text-muted-foreground"> — {n.body}</span>}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="flex gap-2">
        <Button variant="outline" size="sm" asChild>
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={{ view: "requests", ws: workspaceId }}
          >
            <Send className="mr-1.5 h-3.5 w-3.5" />
            Requests to administration
          </Link>
        </Button>
      </div>
    </div>
  );
}
