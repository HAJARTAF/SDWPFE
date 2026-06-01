import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/dashboard/widgets";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ApprovalStatusBadge } from "../approvals/ApprovalStatusBadge";
import { SubmissionPreview } from "../approvals/SubmissionPreview";
import { RevisionTimeline } from "../approvals/RevisionTimeline";
import { ApprovalCommentThread } from "../approvals/ApprovalCommentThread";
import { toast } from "sonner";
import { useState } from "react";

export function PmApprovalDetails({
  workspaceId,
  approvalId,
  open,
  onClose,
}: {
  workspaceId: string;
  approvalId: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [rejectReason, setRejectReason] = useState("");
  const [revisionNote, setRevisionNote] = useState("");
  const [busy, setBusy] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["approval-detail", workspaceId, approvalId],
    queryFn: () => api.designApprovals.get(workspaceId, approvalId!),
    enabled: Boolean(workspaceId && approvalId && open),
  });

  const data = detailQuery.data;
  const approval = data?.approval;

  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: ["design-approvals", workspaceId] });
    await queryClient.invalidateQueries({ queryKey: ["approval-detail", workspaceId, approvalId] });
    await queryClient.invalidateQueries({ queryKey: ["pm-project-review", workspaceId] });
  }

  async function approve(sendToClient?: boolean) {
    if (!approvalId) return;
    setBusy(true);
    try {
      await api.designApprovals.approve(workspaceId, approvalId, { sendToClient });
      toast.success(sendToClient ? "Sent to client for review" : "Approved");
      await invalidate();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!approvalId || !rejectReason.trim()) {
      toast.error("Rejection reason is required");
      return;
    }
    setBusy(true);
    try {
      await api.designApprovals.reject(workspaceId, approvalId, { reason: rejectReason });
      toast.success("Rejected");
      await invalidate();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function requestRevision() {
    if (!approvalId || !revisionNote.trim()) {
      toast.error("Revision instructions are required");
      return;
    }
    setBusy(true);
    try {
      await api.designApprovals.requestRevision(workspaceId, approvalId, {
        instructions: revisionNote,
      });
      toast.success("Revision requested");
      await invalidate();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="pr-8">{approval?.title ?? "Review"}</SheetTitle>
        </SheetHeader>
        {detailQuery.isLoading || !approval ? (
          <p className="py-8 text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="mt-6 space-y-6 pb-8">
            <div className="flex flex-wrap gap-2">
              <ApprovalStatusBadge status={approval.status} />
              <span className="text-xs text-muted-foreground capitalize">
                {approval.subjectType.replace(/_/g, " ")} · v{approval.revisionNumber ?? 1}
              </span>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Preview">
                <SubmissionPreview approval={approval} subject={data.subject} />
              </Panel>
              <div className="space-y-4">
                <Panel title="Details">
                  <dl className="space-y-2 text-sm">
                    <div>
                      <dt className="text-muted-foreground">Creator</dt>
                      <dd className="font-medium">{approval.creatorName}</dd>
                    </div>
                    {approval.projectName ? (
                      <div>
                        <dt className="text-muted-foreground">Project</dt>
                        <dd>{approval.projectName}</dd>
                      </div>
                    ) : null}
                    {data.task?.title ? (
                      <div>
                        <dt className="text-muted-foreground">Task</dt>
                        <dd>{data.task.title}</dd>
                      </div>
                    ) : null}
                  </dl>
                </Panel>
                <Panel title="PM actions">
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={busy} onClick={() => void approve(false)}>
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void approve(true)}
                    >
                      Send to client
                    </Button>
                  </div>
                  <div className="mt-4 space-y-2">
                    <Label>Request revision</Label>
                    <Textarea
                      value={revisionNote}
                      onChange={(e) => setRevisionNote(e.target.value)}
                      rows={2}
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void requestRevision()}
                    >
                      Request revision
                    </Button>
                  </div>
                  <div className="mt-4 space-y-2">
                    <Label>Reject (reason required)</Label>
                    <Textarea
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      rows={2}
                    />
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => void reject()}
                    >
                      Reject
                    </Button>
                  </div>
                </Panel>
              </div>
            </div>
            <Panel title="Timeline">
              <RevisionTimeline approval={approval} />
            </Panel>
            <Panel title="Discussion">
              <ApprovalCommentThread
                workspaceId={workspaceId}
                approvalId={approval.id}
                comments={data.comments}
                onPosted={() => void invalidate()}
              />
            </Panel>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
