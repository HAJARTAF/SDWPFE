import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/dashboard/widgets";
import { PmLoading, PmOfflineBanner, PmPage } from "./PmLayout";
import { PmPendingApprovals } from "./PmPendingApprovals";
import { PmRevisionQueue } from "./PmRevisionQueue";
import { PmDeliverableReview } from "./PmDeliverableReview";
import { PmApprovalAnalytics } from "./PmApprovalAnalytics";
import { PmApprovalDetails } from "./PmApprovalDetails";

type Tab =
  | "pending"
  | "revisions"
  | "approved"
  | "rejected"
  | "deliverables"
  | "client"
  | "analytics";

export function PmApprovalCenter({ workspaceId }: { workspaceId?: string }) {
  const [tab, setTab] = useState<Tab>("pending");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ["design-approvals", workspaceId, tab],
    queryFn: () =>
      api.designApprovals.list(workspaceId!, {
        section:
          tab === "pending"
            ? "pending"
            : tab === "revisions"
              ? "revisions"
              : tab === "approved"
                ? "approved"
                : tab === "rejected"
                  ? "rejected"
                  : tab === "client"
                    ? "pending"
                    : undefined,
      }),
    enabled: Boolean(workspaceId) && tab !== "analytics" && tab !== "deliverables",
  });

  if (!workspaceId) return null;
  if (listQuery.isLoading && tab !== "analytics") return <PmLoading />;

  const data = listQuery.data;
  const counts = data?.counts;
  const approvals = data?.approvals ?? [];
  const isOffline = listQuery.isError;

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "pending", label: "Pending", count: counts?.pending },
    { id: "revisions", label: "Revisions", count: counts?.revisions },
    { id: "approved", label: "Approved", count: counts?.approved },
    { id: "rejected", label: "Rejected", count: counts?.rejected },
    { id: "deliverables", label: "Deliverables" },
    { id: "client", label: "Client review", count: counts?.clientReview },
    { id: "analytics", label: "Analytics" },
  ];

  return (
    <PmPage>
      {isOffline ? <PmOfflineBanner /> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Approval Center</h1>
          <p className="text-sm text-muted-foreground">
            Review submissions, approve deliverables, manage revisions, and track client validation.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void listQuery.refetch()}>
          Sync queue
        </Button>
      </div>

      {counts ? (
        <div className="grid gap-3 sm:grid-cols-5">
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xl font-semibold">{counts.pending}</p>
            <p className="text-xs text-muted-foreground">Awaiting review</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xl font-semibold">{counts.revisions}</p>
            <p className="text-xs text-muted-foreground">Changes requested</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xl font-semibold">{counts.approved}</p>
            <p className="text-xs text-muted-foreground">Approved</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xl font-semibold">{counts.rejected}</p>
            <p className="text-xs text-muted-foreground">Rejected</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xl font-semibold">{counts.total}</p>
            <p className="text-xs text-muted-foreground">Total tracked</p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Button
            key={t.id}
            size="sm"
            variant={tab === t.id ? "default" : "outline"}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.count != null ? ` (${t.count})` : ""}
          </Button>
        ))}
      </div>

      {tab === "analytics" ? (
        <PmApprovalAnalytics workspaceId={workspaceId} />
      ) : tab === "deliverables" ? (
        <Panel title="Deliverables pending validation">
          <PmDeliverableReview workspaceId={workspaceId} />
        </Panel>
      ) : tab === "revisions" ? (
        <PmRevisionQueue items={approvals} onSelect={setSelectedId} />
      ) : (
        <Panel title={tabs.find((t) => t.id === tab)?.label ?? "Queue"}>
          <PmPendingApprovals items={approvals} onSelect={setSelectedId} />
        </Panel>
      )}

      <PmApprovalDetails
        workspaceId={workspaceId}
        approvalId={selectedId}
        open={Boolean(selectedId)}
        onClose={() => setSelectedId(null)}
      />
    </PmPage>
  );
}
