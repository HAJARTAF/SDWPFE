import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useParentEducation } from "@/modules/education/parent/useParentEducation";
import { ParentPageHeader } from "./ParentPageHeader";

export function ParentExams({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, selectChild, selectedStudentId } = useParentEducation(workspaceId);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading exams…</p>;
  }

  return (
    <div className="space-y-6">
      <ParentPageHeader
        title="Exams & grades"
        subtitle="Exam schedule and published results"
        children={hub.children}
        selectedId={selectedStudentId}
        onSelectChild={selectChild}
      />
      <Panel title="Exam schedule" subtitle="Upcoming and past exams">
        <ul className="space-y-3">
          {hub.exams.map((ex) => (
            <li key={ex.id} className="flex justify-between rounded-lg border border-border/60 p-4">
              <div>
                <p className="font-medium">{ex.title}</p>
                <p className="text-xs text-muted-foreground">
                  {ex.subject} · {ex.teacherName} · {ex.room}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {format(new Date(ex.scheduledAt), "EEEE, MMM d · h:mm a")} · {ex.durationMinutes}{" "}
                  min
                </p>
              </div>
              <Badge variant="outline" className="capitalize">
                {ex.status}
              </Badge>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
