import { useEffect, useState } from "react";
import { Panel, AnalyticsChart } from "@/components/dashboard/widgets";
import { api, type AdminAnalyticsReport } from "@/lib/api";

export function AdminAnalytics({ workspaceId }: { workspaceId?: string }) {
  const [data, setData] = useState<AdminAnalyticsReport | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    api.adminEducation
      .analytics(workspaceId)
      .then(setData)
      .catch(() => setData(null));
  }, [workspaceId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Analytics & reports</h1>
        <p className="text-sm text-muted-foreground">
          Performance, engagement, workload, and attendance intelligence
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Attendance trend" subtitle="Monthly rate">
          <AnalyticsChart
            title="Attendance"
            subtitle="Monthly trend"
            data={data?.attendanceTrend ?? []}
            primaryLabel="Rate %"
          />
        </Panel>
        <Panel title="Performance by subject" subtitle="Average scores">
          <AnalyticsChart
            title="Subjects"
            subtitle="Cross-curricular averages"
            data={(data?.performanceBySubject ?? []).map((s) => ({
              label: s.subject,
              value: s.average,
            }))}
            primaryLabel="Avg %"
          />
        </Panel>
      </div>
      <Panel title="Teacher workload" subtitle="Groups and courses per instructor">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4">Teacher</th>
                <th className="py-2 pr-4">Groups</th>
                <th className="py-2">Courses</th>
              </tr>
            </thead>
            <tbody>
              {(data?.teacherWorkload ?? []).map((t) => (
                <tr key={t.teacherId} className="border-b border-border/60">
                  <td className="py-2 pr-4 font-medium">{t.name}</td>
                  <td className="py-2 pr-4">{t.groups}</td>
                  <td className="py-2">{t.courses}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
