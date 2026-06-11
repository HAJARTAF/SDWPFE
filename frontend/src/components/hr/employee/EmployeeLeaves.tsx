import { useCallback, useEffect, useState } from "react";
import { api, type HrLeaveRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";

export function EmployeeLeaves({ workspaceId }: { workspaceId: string }) {
  const [leaves, setLeaves] = useState<HrLeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [leaveType, setLeaveType] = useState("paid_leave");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { leaves: rows } = await api.hr.listLeaves(workspaceId);
      setLeaves(rows);
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!startDate || !endDate) return;
    await api.hr.requestLeave(workspaceId, { leaveType, startDate, endDate, reason });
    setReason("");
    await load();
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader title="My leaves" description="Request time off and track approval status." />
      <Panel title="New request">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={leaveType}
            onChange={(e) => setLeaveType(e.target.value)}
          >
            <option value="paid_leave">Paid leave</option>
            <option value="sick_leave">Sick leave</option>
            <option value="vacation">Vacation</option>
            <option value="emergency">Emergency</option>
            <option value="remote_work">Remote work</option>
          </select>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
          />
          <Input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
          />
          <Input
            className="sm:col-span-2"
            placeholder="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" className="w-fit">
            Submit request
          </Button>
        </form>
      </Panel>
      <Panel title="My requests">
        {leaves.length === 0 ? (
          <HrEmpty message="No leave requests yet." />
        ) : (
          <ul className="space-y-2 text-sm">
            {leaves.map((l) => (
              <li key={l.id} className="flex justify-between rounded border border-border p-2">
                <span>{l.leaveType.replace(/_/g, " ")}</span>
                <span className="text-muted-foreground">{l.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
