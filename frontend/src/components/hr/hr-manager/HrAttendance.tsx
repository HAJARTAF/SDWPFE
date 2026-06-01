import { useCallback, useEffect, useState } from "react";
import { api, type HrAttendance } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";

export function HrAttendance({ workspaceId }: { workspaceId: string }) {
  const [rows, setRows] = useState<HrAttendance[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { attendance } = await api.hr.listAttendance(workspaceId);
      setRows(attendance);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader title="Attendance" description="Daily presence, late arrivals, and overtime." />
      <Panel title="Records">
        {rows.length === 0 ? (
          <HrEmpty message="No attendance records yet. Employees clock in from their dashboard." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2 pr-4">Date</th>
                  <th className="pb-2 pr-4">Status</th>
                  <th className="pb-2 pr-4">In</th>
                  <th className="pb-2 pr-4">Out</th>
                  <th className="pb-2">OT (min)</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border/50">
                    <td className="py-2 pr-4">{new Date(r.date).toLocaleDateString()}</td>
                    <td className="py-2 pr-4">{r.status}</td>
                    <td className="py-2 pr-4">
                      {r.clockIn ? new Date(r.clockIn).toLocaleTimeString() : "—"}
                    </td>
                    <td className="py-2 pr-4">
                      {r.clockOut ? new Date(r.clockOut).toLocaleTimeString() : "—"}
                    </td>
                    <td className="py-2">{r.overtimeMinutes ?? 0}</td>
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
