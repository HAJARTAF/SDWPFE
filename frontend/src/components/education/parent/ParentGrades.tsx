import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useParentEducation } from "@/modules/education/parent/useParentEducation";
import { formatGpa } from "@/modules/education/student/utils";
import { ParentPageHeader } from "./ParentPageHeader";

export function ParentGrades({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading, selectChild, selectedStudentId } = useParentEducation(workspaceId);
  const { grades, gradeSummary, child } = hub;

  const chartData = gradeSummary.bySubject.map((s) => ({ label: s.subject, value: s.average }));

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading grades…</p>;
  }

  return (
    <div className="space-y-6">
      <ParentPageHeader
        title="Academic overview"
        subtitle={`Performance and grades for ${child.name}`}
        children={hub.children}
        selectedId={selectedStudentId}
        onSelectChild={selectChild}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Panel className="p-4">
          <p className="text-xs text-muted-foreground">Weighted average</p>
          <p className="text-2xl font-semibold">
            {gradeSummary.weightedAverage != null ? `${gradeSummary.weightedAverage}%` : "—"}
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs text-muted-foreground">Semester average</p>
          <p className="text-2xl font-semibold">
            {gradeSummary.semesterAverage != null ? `${gradeSummary.semesterAverage}%` : "—"}
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs text-muted-foreground">GPA</p>
          <p className="text-2xl font-semibold">{formatGpa(gradeSummary.gpa)}</p>
        </Panel>
      </div>

      {chartData.length > 0 && (
        <AnalyticsChart
          title="Performance by subject"
          subtitle="Average grade per subject"
          primaryLabel="Average %"
          data={chartData}
        />
      )}

      <Panel title="All grades" subtitle="Teacher comments and coefficients">
        {grades.length === 0 ? (
          <p className="text-sm text-muted-foreground">No grades published yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-4">Subject</th>
                  <th className="pb-2 pr-4">Assessment</th>
                  <th className="pb-2 pr-4">Grade</th>
                  <th className="pb-2 pr-4">Coef.</th>
                  <th className="pb-2">Comment</th>
                </tr>
              </thead>
              <tbody>
                {grades.map((g) => (
                  <tr key={g.id} className="border-b border-border/50">
                    <td className="py-2.5 pr-4">{g.subject}</td>
                    <td className="py-2.5 pr-4 font-medium">{g.title}</td>
                    <td className="py-2.5 pr-4">
                      <Badge>
                        {g.grade}/{g.maxGrade}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-4 text-muted-foreground">{g.coefficient}</td>
                    <td className="py-2.5 text-muted-foreground">{g.comment ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
