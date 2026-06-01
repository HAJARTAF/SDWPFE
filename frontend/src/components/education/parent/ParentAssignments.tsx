import { format } from "date-fns";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useParentEducation } from "@/modules/education/parent/useParentEducation";
import { ParentPageHeader } from "./ParentPageHeader";

export function ParentAssignments({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, selectChild, selectedStudentId } = useParentEducation(workspaceId);

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading assignments…</p>;
  }

  return (
    <div className="space-y-6">
      <ParentPageHeader
        title="Assignments"
        subtitle="Monitor deadlines and submission status (read-only)"
        children={hub.children}
        selectedId={selectedStudentId}
        onSelectChild={selectChild}
      />
      <Panel title="Coursework" subtitle={`${hub.assignments.length} assignments`}>
        {hub.assignments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No assignments.</p>
        ) : (
          <ul className="space-y-3">
            {hub.assignments.map((a) => (
              <li key={a.id} className="rounded-lg border border-border/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{a.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.course} · {a.teacherName} · due{" "}
                      {format(new Date(a.deadline), "MMM d, yyyy")}
                    </p>
                  </div>
                  <Badge
                    variant={a.status === "late" ? "destructive" : "outline"}
                    className="capitalize"
                  >
                    {a.status}
                  </Badge>
                </div>
                {a.grade && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Grade: {a.grade}/{a.maxGrade}
                    {a.teacherComment ? ` · ${a.teacherComment}` : ""}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
