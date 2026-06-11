import { useCallback, useEffect, useState } from "react";
import { api, type HrLeaveRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { HrPageHeader, HrEmpty, HrLoading } from "@/modules/hr/hrShared";

export function HrLeaves({ workspaceId }: { workspaceId: string }) {
  const [leaves, setLeaves] = useState<HrLeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);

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

  async function review(id: string, action: "approve" | "reject") {
    if (action === "approve") await api.hr.approveLeave(workspaceId, id);
    else await api.hr.rejectLeave(workspaceId, id, { hrComment: "Not approved at this time." });
    await load();
  }

  if (loading) return <HrLoading />;

  return (
    <div className="space-y-6">
      <HrPageHeader
        title="Leave management"
        description="Review and approve employee leave requests."
      />
      <Panel title="All requests">
        {leaves.length === 0 ? (
          <HrEmpty message="No leave requests yet." />
        ) : (
          <ul className="space-y-3">
            {leaves.map((l) => (
              <li
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
              >
                <div>
                  <p className="font-medium">{l.leaveType.replace(/_/g, " ")}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(l.startDate).toLocaleDateString()} –{" "}
                    {new Date(l.endDate).toLocaleDateString()} · {l.status}
                  </p>
                  {l.reason ? <p className="mt-1 text-sm">{l.reason}</p> : null}
                </div>
                {l.status === "pending" ? (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => review(l.id, "approve")}>
                      Approve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => review(l.id, "reject")}>
                      Reject
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
