import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  Award,
  BookOpen,
  ClipboardList,
  GraduationCap,
  MessageSquare,
  TrendingUp,
} from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useParentEducation } from "@/modules/education/parent/useParentEducation";
import { formatGpa } from "@/modules/education/student/utils";
import { ParentChildSelector } from "./ParentChildSelector";
import { cn } from "@/lib/utils";

export function ParentHome({ workspaceId, sector }: { workspaceId?: string; sector: string }) {
  const { hub, isLoading, selectChild, selectedStudentId } = useParentEducation(workspaceId);
  const { stats, child, upcomingExams, recentGrades, recentAssignments, recentAnnouncements } = hub;

  const statCards = [
    {
      label: "Attendance rate",
      value: stats.attendanceRate != null ? `${stats.attendanceRate}%` : "—",
      icon: GraduationCap,
      view: "attendance",
    },
    { label: "Upcoming exams", value: String(stats.upcomingExams), icon: BookOpen, view: "exams" },
    {
      label: "Pending assignments",
      value: String(stats.pendingAssignments),
      icon: ClipboardList,
      view: "assignments",
    },
    {
      label: "Weighted average",
      value: stats.weightedAverage != null ? `${stats.weightedAverage}%` : "—",
      icon: TrendingUp,
      view: "grades",
    },
    { label: "GPA", value: formatGpa(stats.gpa), icon: Award, view: "grades" },
  ];

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading parent portal…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Parent portal</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitoring <span className="font-medium text-foreground">{child.name}</span>
          </p>
        </div>
        <ParentChildSelector
          children={hub.children}
          selectedId={selectedStudentId}
          onSelect={selectChild}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {statCards.map((s) => {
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
        <Panel title="Recent grades" subtitle="Latest published results">
          {recentGrades.length === 0 ? (
            <p className="text-sm text-muted-foreground">No grades yet.</p>
          ) : (
            <ul className="space-y-3">
              {recentGrades.map((g) => (
                <li
                  key={g.id}
                  className="flex justify-between rounded-lg border border-border/60 p-3"
                >
                  <div>
                    <p className="text-sm font-medium">{g.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {g.subject} · {g.teacherName}
                    </p>
                  </div>
                  <Badge>
                    {g.grade}/{g.maxGrade}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Upcoming exams" subtitle="Scheduled assessments">
          {upcomingExams.length === 0 ? (
            <p className="text-sm text-muted-foreground">No exams scheduled.</p>
          ) : (
            <ul className="space-y-3">
              {upcomingExams.map((ex) => (
                <li
                  key={ex.id}
                  className="flex justify-between rounded-lg border border-border/60 p-3"
                >
                  <div>
                    <p className="text-sm font-medium">{ex.title}</p>
                    <p className="text-xs text-muted-foreground">{ex.subject}</p>
                  </div>
                  <Badge variant="outline">{format(new Date(ex.scheduledAt), "MMM d")}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Assignment deadlines" subtitle="Read-only progress monitoring">
          <ul className="divide-y divide-border">
            {recentAssignments.map((a) => (
              <li key={a.id} className="flex justify-between py-3 text-sm">
                <span>{a.title}</span>
                <Badge variant="outline" className="capitalize">
                  {a.status}
                </Badge>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Announcements" subtitle="School & class updates">
          {recentAnnouncements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No announcements.</p>
          ) : (
            <ul className="space-y-3">
              {recentAnnouncements.map((a) => (
                <li key={a.id} className="rounded-lg border border-border/60 p-3">
                  <p className="text-sm font-medium">{a.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{a.content}</p>
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" size="sm" className="mt-3 gap-1" asChild>
            <Link
              to="/dashboard/$sector"
              params={{ sector }}
              search={{ view: "messages", ws: workspaceId }}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Message teachers
            </Link>
          </Button>
        </Panel>
      </div>
    </div>
  );
}
