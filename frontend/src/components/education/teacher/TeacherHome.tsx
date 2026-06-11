import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  AlertTriangle,
  Bell,
  Calendar,
  ClipboardCheck,
  ClipboardList,
  FileText,
  GraduationCap,
  Megaphone,
  MessageSquare,
  Send,
} from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import { SESSION_LABELS } from "@/modules/education/student/timetableUtils";
import { TeacherEducationBanner } from "./TeacherEducationBanner";

export function TeacherHome({ workspaceId, sector }: { workspaceId?: string; sector: string }) {
  const { hub, teachingCourses, isLoading, isOffline, isEmpty } = useTeacherEducation(workspaceId);
  const {
    stats,
    todayClasses = [],
    upcomingExams,
    recentAnnouncements,
    submissionsToReview = [],
    notifications = [],
    gradeWorkflow,
    activityHistory = [],
  } = hub;

  const quickActions = [
    { label: "Mark attendance", icon: ClipboardCheck, view: "attendance" },
    { label: "Assignments", icon: ClipboardList, view: "assignments" },
    { label: "Enter grades", icon: GraduationCap, view: "exams" },
    { label: "Announcement", icon: Megaphone, view: "announcements" },
    { label: "Resources", icon: FileText, view: "documents" },
    { label: "Timetable", icon: Calendar, view: "timetable" },
    { label: "Messages", icon: MessageSquare, view: "messages" },
  ];

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading teaching hub...</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Teaching hub</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {teachingCourses.length
            ? `Courses: ${teachingCourses.join(", ")} - synchronized with students, parents, and administration.`
            : "Your class workspace - attendance, grades, assignments, resources, and communication."}
        </p>
        {hub.meta?.className ? (
          <p className="text-xs text-muted-foreground">Class: {hub.meta.className}</p>
        ) : null}
      </div>

      {isOffline && <TeacherEducationBanner variant="offline" />}
      {isEmpty && !isOffline && <TeacherEducationBanner variant="empty" />}

      <div className="flex flex-wrap gap-2">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <Button key={action.view} variant="outline" size="sm" asChild>
              <Link
                to="/dashboard/$sector"
                params={{ sector }}
                search={{ view: action.view, ws: workspaceId }}
              >
                <Icon className="mr-1.5 h-3.5 w-3.5" />
                {action.label}
              </Link>
            </Button>
          );
        })}
      </div>

      {(stats.unreadNotifications ?? 0) > 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-[var(--sector-primary)]/30 bg-[var(--sector-glow)] px-4 py-3 text-sm">
          <Bell className="h-4 w-4 shrink-0" />
          <span>{stats.unreadNotifications} notification(s)</span>
        </div>
      ) : null}

      {gradeWorkflow && gradeWorkflow.pending > 0 ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          {gradeWorkflow.pending} grade(s) awaiting administration validation before students can
          see them.
        </div>
      ) : null}

      {stats.absenceAlerts > 0 ? (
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
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Today's classes" subtitle="From administration timetable">
          {todayClasses.length === 0 ? (
            <p className="text-sm text-muted-foreground">No classes scheduled today.</p>
          ) : (
            <ul className="space-y-2">
              {todayClasses.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border p-3"
                  style={{ borderLeftWidth: 4, borderLeftColor: item.color }}
                >
                  <p className="text-sm font-medium">{item.title ?? item.subject}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.startTime}-{item.endTime}
                    {item.room ? ` - ${item.room}` : ""}
                    {" - "}
                    {item.sessionTypeLabel ?? SESSION_LABELS[item.sessionType ?? "cours"]}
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
              {submissionsToReview.slice(0, 5).map((submission) => (
                <li key={String(submission._id ?? submission.id)} className="text-sm">
                  Submission received - review in assignments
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
              {upcomingExams.map((exam) => (
                <li key={exam.id} className="flex justify-between rounded-lg border p-3 text-sm">
                  <span>{exam.title}</span>
                  <Badge variant="outline">{format(new Date(exam.scheduledAt), "MMM d")}</Badge>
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
              {recentAnnouncements.map((announcement) => (
                <li key={announcement.id} className="rounded-lg border p-3 text-sm">
                  <p className="font-medium">{announcement.title}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {announcement.content}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Activity history" subtitle="Saved teacher actions">
        {activityHistory.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
        ) : (
          <ul className="space-y-2">
            {activityHistory.slice(0, 8).map((activity) => (
              <li
                key={activity.id}
                className="flex justify-between gap-3 rounded-lg border p-3 text-sm"
              >
                <div>
                  <p className="font-medium">{activity.action}</p>
                  <p className="text-xs text-muted-foreground">{activity.title}</p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {format(new Date(activity.at), "MMM d, h:mm a")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {notifications.length > 0 ? (
        <Panel title="Notifications">
          <ul className="space-y-2">
            {notifications.slice(0, 5).map((notification) => (
              <li key={notification.id} className="text-sm">
                <span className="font-medium">{notification.title}</span>
                {notification.body ? (
                  <span className="text-muted-foreground"> - {notification.body}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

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
