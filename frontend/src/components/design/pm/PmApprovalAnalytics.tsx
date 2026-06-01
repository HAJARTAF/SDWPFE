import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";

export function PmApprovalAnalytics({ workspaceId }: { workspaceId?: string }) {
  const q = useQuery({
    queryKey: ["approval-analytics", workspaceId],
    queryFn: () => api.designApprovals.getAnalytics(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const stats = q.data?.stats;
  const charts = q.data?.charts;

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading analytics…</p>;
  if (!stats) return null;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{stats.pending}</p>
          <p className="text-sm text-muted-foreground">Pending</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{stats.avgTurnaroundHours}h</p>
          <p className="text-sm text-muted-foreground">Avg turnaround</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{stats.revisionRate}%</p>
          <p className="text-sm text-muted-foreground">Revision rate</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-2xl font-semibold">{stats.clientApprovalRate}%</p>
          <p className="text-sm text-muted-foreground">Client approval</p>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Approval trends (30d)">
          <ul className="space-y-2 text-sm">
            {(charts?.approvalTrends ?? []).slice(-7).map((row) => (
              <li key={row.label} className="flex justify-between">
                <span>{row.label}</span>
                <span>
                  <Badge variant="outline" className="mr-1">
                    {row.submitted} in
                  </Badge>
                  <Badge variant="secondary">{row.approved} ok</Badge>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Reviewer workload">
          <ul className="space-y-2 text-sm">
            {(charts?.reviewerWorkload ?? []).map((row) => (
              <li key={row.label} className="flex justify-between">
                <span>{row.label}</span>
                <Badge variant="secondary">{row.value}</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
