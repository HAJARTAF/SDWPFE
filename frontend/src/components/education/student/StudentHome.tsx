import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  Award,
  BookOpen,
  Calendar,
  ClipboardList,
  FileText,
  GraduationCap,
  Megaphone,
  MessageSquare,
  Send,
  TrendingUp,
} from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";
import { formatGpa, gradePercent } from "@/modules/education/student/utils";
import { cn } from "@/lib/utils";
import { StudentEducationBanner } from "./StudentEducationBanner";

export function StudentHome({ workspaceId, sector }: { workspaceId?: string; sector: string }) {
  const { hub, isLoading, isOffline, isEmpty } = useStudentEducation(workspaceId);
  const {
    stats,
    upcomingExams,
    recentAssignments,
    todayClasses = [],
    recentGrades = [],
    announcements = [],
    notifications,
  } = {
    ...hub,
    todayClasses: hub.timetable?.todayClasses ?? [],
    recentGrades: hub.recentGrades ?? hub.grades.slice(0, 4),
    announcements: hub.announcements?.slice(0, 3) ?? [],
  };

  const statCards = [
    {
      label: "Pending assignments",
      value: String(stats.pendingAssignments),
      icon: ClipboardList,
      view: "assignments",
    },
    { label: "Upcoming exams", value: String(stats.upcomingExams), icon: BookOpen, view: "exams" },
    {
      label: "Weighted average",
      value: stats.weightedAverage != null ? `${stats.weightedAverage}%` : "—",
      icon: TrendingUp,
      view: "grades",
    },
    { label: "GPA", value: formatGpa(stats.gpa), icon: Award, view: "grades" },
    {
      label: "Attendance",
      value: stats.attendanceRate != null ? `${stats.attendanceRate}%` : "—",
      icon: GraduationCap,
      view: "attendance",
    },
  ];

  const quickActions = [
    { label: "Timetable", icon: Calendar, view: "calendar" },
    { label: "Assignments", icon: ClipboardList, view: "assignments" },
    { label: "Send request", icon: Send, view: "requests" },
    { label: "Grades", icon: Award, view: "grades" },
  ];

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading your student hub…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
        <h1 className="text-2xl font-semibold tracking-tight">Student hub</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Synchronized with administration, professors, and your class timetable.
        </p>
        {hub.meta?.className && (
          <p className="mt-1 text-xs text-muted-foreground">Class: {hub.meta.className}</p>
        )}
      </div>

      {isOffline && <StudentEducationBanner variant="offline" />}
      {isEmpty && !isOffline && <StudentEducationBanner variant="empty" />}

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
                "group rounded-xl border border-border bg-card p-4 transition-all",
                "hover:border-[var(--sector-primary)]/40 hover:shadow-md animate-in fade-in slide-in-from-bottom-2",
              )}
              style={{ animationDelay: `${i * 60}ms`, animationFillMode: "both" }}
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
                  className="rounded-lg border border-border/60 p-3"
                  style={{
                    borderLeftWidth: 3,
                    borderLeftColor: c.color ?? "var(--sector-primary)",
                  }}
                >
                  <p className="text-sm font-medium">{c.subject}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.startTime} – {c.endTime}
                    {c.room ? ` · ${c.room}` : ""}
                    {c.professorName ? ` · ${c.professorName}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" size="sm" className="mt-3" asChild>
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "calendar", ws: workspaceId }}
            >
              Full timetable
            </Link>
          </Button>
        </Panel>

        <Panel title="Upcoming exams" subtitle="Published by administration or professors">
          {upcomingExams.length === 0 ? (
            <p className="text-sm text-muted-foreground">No exams scheduled.</p>
          ) : (
            <ul className="space-y-3">
              {upcomingExams.map((ex) => (
                <li
                  key={ex.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border/60 p-3 transition-colors hover:bg-muted/40"
                >
                  <div>
                    <p className="text-sm font-medium">{ex.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {ex.subject} · {ex.room}
                    </p>
                  </div>
                  <Badge variant="outline">{format(new Date(ex.scheduledAt), "MMM d")}</Badge>
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" size="sm" className="mt-3" asChild>
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "exams", ws: workspaceId }}
            >
              View all exams
            </Link>
          </Button>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Recent grades" subtitle="Published by your professors">
          {recentGrades.length === 0 ? (
            <p className="text-sm text-muted-foreground">No grades published yet.</p>
          ) : (
            <ul className="space-y-2">
              {recentGrades.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-3 py-1">
                  <div>
                    <p className="text-sm font-medium">{g.title}</p>
                    <p className="text-xs text-muted-foreground">{g.subject}</p>
                  </div>
                  <Badge>{gradePercent(g.grade, g.maxGrade)}%</Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Announcements" subtitle="Administration & school">
          {announcements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No announcements.</p>
          ) : (
            <ul className="space-y-3">
              {announcements.map((a) => (
                <li key={a.id}>
                  <p className="text-sm font-medium">{a.title}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{a.content}</p>
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" size="sm" className="mt-3" asChild>
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "announcements", ws: workspaceId }}
            >
              <Megaphone className="mr-1.5 h-3.5 w-3.5" />
              All announcements
            </Link>
          </Button>
        </Panel>
      </div>

      <Panel title="Pending assignments" subtitle="Created by your professors">
        <ul className="divide-y divide-border">
          {recentAssignments.length === 0 ? (
            <li className="py-3 text-sm text-muted-foreground">No assignments yet.</li>
          ) : (
            recentAssignments.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="text-sm font-medium">{a.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.course} · due {format(new Date(a.deadline), "MMM d")}
                  </p>
                </div>
                <Badge variant={a.status === "graded" ? "default" : "outline"}>{a.status}</Badge>
              </li>
            ))
          )}
        </ul>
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

      {notifications.filter((n) => !n.readAt).length > 0 && (
        <Panel title="Notifications" subtitle="Assignments, grades, timetable, messages">
          <ul className="space-y-2">
            {notifications
              .filter((n) => !n.readAt)
              .slice(0, 5)
              .map((n) => (
                <li key={n.id} className="flex items-center gap-2 text-sm">
                  <MessageSquare className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>{n.title}</span>
                </li>
              ))}
          </ul>
          <Button variant="ghost" size="sm" className="mt-3" asChild>
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "notifications", ws: workspaceId }}
            >
              Notification center
            </Link>
          </Button>
        </Panel>
      )}
    </div>
  );
}
