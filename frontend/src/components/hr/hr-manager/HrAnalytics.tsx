import { useCallback, useEffect, useState } from "react";
import { api, type HrAnalytics } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading, HrStatCard } from "@/modules/hr/hrShared";

export function HrAnalytics({ workspaceId }: { workspaceId: string }) {
  const [data, setData] = useState<HrAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const analytics = await api.hr.getAnalytics(workspaceId);
        if (!cancelled) setData(analytics);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  if (loading) return <HrLoading />;
  if (!data) return <HrEmpty message="Analytics unavailable." />;

  return (
    <div className="space-y-6">
      <HrPageHeader title="HR analytics" description="Aggregated metrics from live workspace data." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <HrStatCard label="Open positions" value={data.openPositions} />
        <HrStatCard label="Avg performance" value={data.avgPerformance} />
        <HrStatCard
          label="Payroll periods"
          value={data.payrollTrend.length}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Attendance (30d)">
          <ul className="space-y-1 text-sm">
            {Object.entries(data.attendanceByStatus).map(([k, v]) => (
              <li key={k} className="flex justify-between">
                <span>{k}</span>
                <span>{v}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Leave requests (30d)">
          <ul className="space-y-1 text-sm">
            {Object.entries(data.leaveByStatus).map(([k, v]) => (
              <li key={k} className="flex justify-between">
                <span>{k}</span>
                <span>{v}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Recruitment pipeline">
          <ul className="space-y-1 text-sm">
            {Object.entries(data.recruitmentPipeline).map(([k, v]) => (
              <li key={k} className="flex justify-between">
                <span>{k}</span>
                <span>{v}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Payroll trend">
          {data.payrollTrend.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payroll history.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {data.payrollTrend.map((p) => (
                <li key={p.period} className="flex justify-between">
                  <span>{p.period}</span>
                  <span>
                    {p.total.toLocaleString(undefined, {
                      style: "currency",
                      currency: "USD",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
