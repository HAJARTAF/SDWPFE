import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { useTeacherEducation } from "@/modules/education/teacher/useTeacherEducation";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function TeacherAnalytics({ workspaceId }: { workspaceId?: string }) {
  const { hub, isLoading } = useTeacherEducation(workspaceId);
  const { analytics, assignmentAnalytics, gradeSummary } = hub;

  const perfData = assignmentAnalytics.map((a) => ({
    label: a.title.length > 18 ? `${a.title.slice(0, 16)}…` : a.title,
    value: a.rate,
  }));

  const engagementData = [
    { label: "Submissions", value: analytics.submissionRate },
    { label: "Attendance", value: analytics.attendanceRate ?? 0 },
    { label: "Avg grade", value: analytics.averageGrade ?? 0 },
  ];

  if (isLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading analytics…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Class analytics</h1>
        <p className="text-sm text-muted-foreground">
          Performance, completion, attendance, and engagement
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Panel className="p-4">
          <p className="text-xs text-muted-foreground">Submission rate</p>
          <p className="text-2xl font-semibold">{analytics.submissionRate}%</p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs text-muted-foreground">Attendance</p>
          <p className="text-2xl font-semibold">
            {analytics.attendanceRate != null ? `${analytics.attendanceRate}%` : "—"}
          </p>
        </Panel>
        <Panel className="p-4">
          <p className="text-xs text-muted-foreground">Class average</p>
          <p className="text-2xl font-semibold">
            {analytics.averageGrade != null ? `${analytics.averageGrade}%` : "—"}
          </p>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Assignment completion" subtitle="Submission rate by assignment">
          {perfData.length === 0 ? (
            <p className="text-sm text-muted-foreground">No assignment data yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={perfData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="var(--sector-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <AnalyticsChart
          title="Engagement overview"
          subtitle="Key class indicators"
          primaryLabel="Score"
          data={engagementData}
        />
      </div>

      {gradeSummary.bySubject.length > 0 && (
        <Panel title="By subject" subtitle="Average grade per subject">
          <ul className="grid gap-2 sm:grid-cols-2">
            {gradeSummary.bySubject.map((s) => (
              <li
                key={s.subject}
                className="flex justify-between rounded-lg border border-border/60 px-3 py-2 text-sm"
              >
                <span>{s.subject}</span>
                <span className="font-medium">{s.average}%</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
