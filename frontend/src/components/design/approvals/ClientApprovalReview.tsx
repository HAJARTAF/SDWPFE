import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/dashboard/widgets";
import { ApprovalStatusBadge } from "./ApprovalStatusBadge";
import { SubmissionPreview } from "./SubmissionPreview";
import { toast } from "sonner";
import { useState } from "react";

export function ClientApprovalReview({ workspaceId }: { workspaceId?: string }) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");

  const listQuery = useQuery({
    queryKey: ["client-approvals", workspaceId],
    queryFn: () => api.designApprovals.list(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const detailQuery = useQuery({
    queryKey: ["approval-detail", workspaceId, selectedId],
    queryFn: () => api.designApprovals.get(workspaceId!, selectedId!),
    enabled: Boolean(workspaceId && selectedId),
  });

  const items = (listQuery.data?.approvals ?? []).filter(
    (a) => a.clientVisible || a.status === "client_review",
  );

  async function submitClientStatus(status: "approved" | "changes_requested") {
    if (!workspaceId || !selectedId) return;
    try {
      await api.designClient.clientFeedback(workspaceId, selectedId, {
        clientStatus: status,
        feedback,
      });
      toast.success(status === "approved" ? "Approved" : "Revision requested");
      setFeedback("");
      await queryClient.invalidateQueries({ queryKey: ["client-approvals", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["design-client-hub", workspaceId] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not submit feedback");
    }
  }

  const approval = detailQuery.data?.approval;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Deliverable feedback</h1>
        <p className="text-sm text-muted-foreground">
          Review work shared by your project manager and approve or request changes.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Shared with you">
          <ul className="space-y-2">
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing pending your review.</p>
            ) : (
              items.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedId(a.id)}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${
                    selectedId === a.id ? "border-primary bg-primary/5" : ""
                  }`}
                >
                  <p className="font-medium">{a.title}</p>
                  <ApprovalStatusBadge status={a.status} />
                </button>
              ))
            )}
          </ul>
        </Panel>
        {approval ? (
          <Panel title={approval.title}>
            <SubmissionPreview approval={approval} subject={detailQuery.data?.subject} />
            <Textarea
              className="mt-4"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Your feedback…"
              rows={3}
            />
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => void submitClientStatus("approved")}>
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void submitClientStatus("changes_requested")}
              >
                Request changes
              </Button>
            </div>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
