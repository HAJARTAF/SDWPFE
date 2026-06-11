import { useState } from "react";
import { format } from "date-fns";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  BarChart3,
  Bell,
  Calendar,
  ClipboardCheck,
  GraduationCap,
  MessageSquare,
  School,
  Users,
} from "lucide-react";
import { Panel, StatCard } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAdminEducation } from "@/modules/education/admin/useAdminEducation";
import { AdminWorkspaceSelector } from "./AdminWorkspaceSelector";

export function AdminHome({
  workspaceId,
  sector,
  isDepartmentHead,
}: {
  workspaceId?: string;
  sector: string;
  isDepartmentHead?: boolean;
}) {
  const { hub, isLoading, isOffline, isEmpty } = useAdminEducation(workspaceId);
  const { stats, activities, workspace } = hub;
  const [upcomingOpen, setUpcomingOpen] = useState(false);
  const upcomingCategories = [
    { label: "Exams", items: stats.upcomingEvents.filter((e) => e.eventType === "exam") },
    {
      label: "Assignments",
      items: stats.upcomingEvents.filter((e) => e.eventType === "assignment"),
    },
    { label: "Announcements", items: stats.recentAnnouncements ?? [] },
    {
      label: "Events",
      items: stats.upcomingEvents.filter(
        (e) => !["exam", "assignment", "meeting"].includes(e.eventType),
      ),
    },
    { label: "Meetings", items: stats.upcomingEvents.filter((e) => e.eventType === "meeting") },
    { label: "Deadlines", items: stats.upcomingEvents.filter((e) => e.eventType === "assignment") },
  ];

  if (isLoading) {
    return (
      <p className="animate-pulse text-sm text-muted-foreground">Loading administration hub…</p>
    );
  }

  return (
    <div className="space-y-6">
      {isOffline ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
          Cannot reach the API. Start MongoDB and the backend, then refresh.
        </div>
      ) : null}

      <div className="relative overflow-hidden rounded-xl border border-border bg-card p-6">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{ background: "linear-gradient(135deg, var(--sector-glow), transparent 60%)" }}
        />
        <div className="relative">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {isDepartmentHead ? "Department head" : "Administration"}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
            {workspace.name}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Central academic management — grades, classes, timetables, people, attendance, exams,
            and requests across the school.
          </p>
        </div>
      </div>

      <AdminWorkspaceSelector
        hierarchy={hub.hierarchy}
        sector={sector}
        departmentWorkspaceId={workspaceId}
      />

      {isEmpty ? (
        <div className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-6 text-center text-sm">
          <p className="font-medium">No academic structure yet</p>
          <p className="mt-2 text-muted-foreground">
            Create <strong>grades</strong> and <strong>classes</strong>, then enroll students via
            People.
          </p>
          <Link
            to="/dashboard/$sector"
            params={{ sector }}
            search={{ view: "grades-groups", ws: workspaceId }}
            className="mt-3 inline-block text-[var(--sector-primary)] underline"
          >
            Go to Grades & groups
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          stat={{
            id: "s1",
            label: "Students",
            value: String(stats.totalStudents),
            hint: "enrolled",
            icon: GraduationCap,
          }}
        />
        <StatCard
          stat={{
            id: "s2",
            label: "Teachers",
            value: String(stats.totalTeachers),
            hint: "faculty",
            icon: Users,
          }}
        />
        <StatCard
          stat={{
            id: "s3",
            label: "Classes",
            value: String(stats.totalGroups),
            hint: "workspaces",
            icon: School,
          }}
        />
        <StatCard
          stat={{
            id: "s4",
            label: "Attendance",
            value: stats.attendanceRate != null ? `${stats.attendanceRate}%` : "—",
            hint: "school-wide",
            icon: BarChart3,
          }}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/dashboard/$sector"
          params={{ sector }}
          search={{ view: "requests", ws: workspaceId }}
          className="flex items-center gap-3 rounded-xl border border-border p-4 transition-colors hover:bg-muted/50"
        >
          <AlertCircle className="h-8 w-8 text-amber-600" />
          <div>
            <p className="font-medium">Pending requests</p>
            <p className="text-2xl font-semibold">{stats.pendingRequests ?? 0}</p>
          </div>
        </Link>
        <Link
          to="/dashboard/$sector"
          params={{ sector }}
          search={{ view: "grade-validation", ws: workspaceId }}
          className="flex items-center gap-3 rounded-xl border border-border p-4 transition-colors hover:bg-muted/50"
        >
          <ClipboardCheck className="h-8 w-8 text-[var(--sector-primary)]" />
          <div>
            <p className="font-medium">Grades to validate</p>
            <p className="text-2xl font-semibold">{stats.pendingGradeValidations ?? 0}</p>
          </div>
        </Link>
      </div>

      <Panel title="Academic operations" subtitle="Quick access">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { view: "grades-groups", label: "Grades & classes", icon: School },
            { view: "students", label: "Students", icon: GraduationCap },
            { view: "professors", label: "Teachers", icon: Users },
            ...(isDepartmentHead
              ? [{ view: "parents" as const, label: "Parents", icon: Users }]
              : []),
            { view: "calendar", label: "Class timetables", icon: Calendar },
            ...(isDepartmentHead
              ? [
                  {
                    view: "teacher-timetable" as const,
                    label: "Professor timetables",
                    icon: Calendar,
                  },
                ]
              : []),
            { view: "attendance", label: "Attendance", icon: BarChart3 },
            { view: "exams", label: "Exams", icon: GraduationCap },
            { view: "grade-validation", label: "Validate grades", icon: ClipboardCheck },
            { view: "requests", label: "Requests", icon: AlertCircle },
            { view: "announcements", label: "Announcements", icon: Bell },
            ...(isDepartmentHead
              ? []
              : [{ view: "messages" as const, label: "Messaging", icon: MessageSquare }]),
            { view: "analytics", label: "Analytics", icon: BarChart3 },
          ].map((item) => (
            <Link
              key={item.view}
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: item.view, ws: workspaceId }}
              className="flex items-center gap-3 rounded-lg border border-border/60 px-3 py-3 text-sm transition-colors hover:bg-accent"
            >
              <item.icon className="h-4 w-4 text-[var(--sector-primary)]" />
              {item.label}
            </Link>
          ))}
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Recent activity" subtitle="Announcements & events">
          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recent activity.</p>
          ) : (
            <ul className="space-y-2">
              {activities.map((a, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-sm"
                >
                  <span>
                    <Badge variant="outline" className="mr-2 text-[10px]">
                      {a.type}
                    </Badge>
                    {a.title}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(a.at), "MMM d")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Upcoming" subtitle={`${stats.upcomingExams} exams scheduled`}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mb-3"
            onClick={() => setUpcomingOpen((open) => !open)}
          >
            {upcomingOpen ? "Close panel" : "Open panel"}
          </Button>
          <ul className="space-y-2">
            {stats.upcomingEvents.slice(0, 5).map((e) => (
              <li
                key={e.id}
                className="flex items-center gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm"
              >
                <Calendar className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <p className="font-medium">{e.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(e.startAt), "EEE MMM d · h:mm a")}
                    {e.course ? ` · ${e.course}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {upcomingOpen ? (
        <Panel
          title="Upcoming panel"
          subtitle="Live exams, assignments, announcements, events, meetings, and deadlines"
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {upcomingCategories.map((category) => (
              <div key={category.label} className="rounded-lg border border-border/60 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">{category.label}</h3>
                  <Badge variant="secondary">{category.items.length}</Badge>
                </div>
                {category.items.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No live records.</p>
                ) : (
                  <ul className="space-y-2">
                    {category.items.slice(0, 6).map((item) => (
                      <li key={item.id} className="rounded-md bg-muted/30 px-2 py-1.5 text-xs">
                        <p className="font-medium">{item.title}</p>
                        {"startAt" in item && item.startAt ? (
                          <p className="text-muted-foreground">
                            {format(new Date(item.startAt), "MMM d, h:mm a")}
                          </p>
                        ) : "createdAt" in item && item.createdAt ? (
                          <p className="text-muted-foreground">
                            {format(new Date(item.createdAt), "MMM d")}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
