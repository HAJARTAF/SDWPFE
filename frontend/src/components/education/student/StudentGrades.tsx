import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { useStudentEducation } from "@/modules/education/student/useStudentEducation";
import { formatGpa, gradePercent } from "@/modules/education/student/utils";

export function StudentGrades({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading } = useStudentEducation(workspaceId);
  const { gradeSummary, grades } = hub;

  const chartData = useMemo(
    () => gradeSummary.bySubject.map((s) => ({ subject: s.subject, average: s.average })),
    [gradeSummary.bySubject],
  );

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading grades…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Grades</h1>
        <p className="text-sm text-muted-foreground">Weighted averages and published results</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Weighted average",
            value: gradeSummary.weightedAverage != null ? `${gradeSummary.weightedAverage}%` : "—",
          },
          {
            label: "Semester average",
            value: gradeSummary.semesterAverage != null ? `${gradeSummary.semesterAverage}%` : "—",
          },
          {
            label: "Yearly average",
            value: gradeSummary.yearlyAverage != null ? `${gradeSummary.yearlyAverage}%` : "—",
          },
          { label: "GPA (4.0 scale)", value: formatGpa(gradeSummary.gpa) },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-md"
          >
            <p className="text-xs text-muted-foreground">{card.label}</p>
            <p className="mt-2 text-3xl font-semibold" style={{ color: "var(--sector-primary)" }}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {chartData.length > 0 && (
        <Panel title="Average by subject" subtitle="Weighted percentage">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="subject" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="average" fill="var(--sector-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      )}

      <Panel title="All grades" subtitle={`${grades.length} published`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="pb-2 pr-4">Subject</th>
                <th className="pb-2 pr-4">Assessment</th>
                <th className="pb-2 pr-4">Score</th>
                <th className="pb-2 pr-4">%</th>
                <th className="pb-2">Coef.</th>
              </tr>
            </thead>
            <tbody>
              {grades.map((g) => (
                <tr key={g.id} className="border-b border-border/50 last:border-0">
                  <td className="py-3 pr-4 font-medium">{g.subject}</td>
                  <td className="py-3 pr-4">
                    <div>{g.title}</div>
                    {g.comment && <p className="text-xs text-muted-foreground">{g.comment}</p>}
                  </td>
                  <td className="py-3 pr-4">
                    {g.grade}/{g.maxGrade}
                  </td>
                  <td className="py-3 pr-4">{gradePercent(g.grade, g.maxGrade)}%</td>
                  <td className="py-3">
                    <Badge variant="outline">×{g.coefficient}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
