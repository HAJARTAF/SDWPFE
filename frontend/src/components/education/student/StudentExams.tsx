import { format } from "date-fns";
import { Clock, MapPin } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";
import { daysUntil } from "@/modules/education/student/utils";
import { cn } from "@/lib/utils";
import type { StudentEducationExam } from "@/modules/education/student/types";
import { StudentEducationBanner } from "./StudentEducationBanner";

function ExamCard({ ex }: { ex: StudentEducationExam }) {
  const days = daysUntil(ex.scheduledAt);
  return (
    <div className="group rounded-xl border border-border bg-card p-5 transition-all hover:border-[var(--sector-primary)]/40 hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <Badge variant="outline" className="capitalize">
          {ex.examType}
        </Badge>
        {ex.status === "upcoming" && days >= 0 && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-medium",
              days <= 7 ? "bg-rose-500/10 text-rose-600" : "bg-muted text-muted-foreground",
            )}
          >
            {days === 0 ? "Today" : `${days}d`}
          </span>
        )}
      </div>
      <h3 className="mt-3 font-semibold">{ex.title}</h3>
      <p className="text-sm text-muted-foreground">{ex.subject}</p>
      <p className="mt-1 text-xs text-muted-foreground">{ex.teacherName}</p>
      <div className="mt-4 space-y-2 text-xs text-muted-foreground">
        <p className="flex items-center gap-2">
          <Clock className="h-3.5 w-3.5" />
          {format(new Date(ex.scheduledAt), "EEE, MMM d · h:mm a")} · {ex.durationMinutes} min
        </p>
        {ex.room && (
          <p className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5" />
            {ex.room}
          </p>
        )}
      </div>
    </div>
  );
}

export function StudentExams({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, isOffline, isEmpty } = useStudentEducation(workspaceId);
  const upcoming = hub.exams.filter((e) => e.status === "upcoming");
  const completed = hub.completedExams ?? hub.exams.filter((e) => e.status === "completed");

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading exams…</p>;
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Exams</h1>
        <p className="text-sm text-muted-foreground">
          Scheduled by administration or your professors — view only
        </p>
      </div>

      {isOffline && <StudentEducationBanner variant="offline" />}
      {isEmpty && upcoming.length === 0 && completed.length === 0 && !isOffline && (
        <StudentEducationBanner variant="empty" />
      )}

      <section>
        <h2 className="mb-4 text-lg font-medium">Upcoming</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {upcoming.map((ex) => (
            <ExamCard key={ex.id} ex={ex} />
          ))}
        </div>
        {upcoming.length === 0 && (
          <Panel>
            <p className="text-center text-sm text-muted-foreground">No upcoming exams.</p>
          </Panel>
        )}
      </section>

      {completed.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-medium">Completed</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {completed.map((ex) => (
              <ExamCard key={ex.id} ex={ex} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
