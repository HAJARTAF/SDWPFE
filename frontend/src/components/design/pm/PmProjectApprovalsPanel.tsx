import { useState } from "react";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { api, type DesignApprovalItem } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ApprovalStatusBadge } from "../approvals/ApprovalStatusBadge";
import { PmApprovalDetails } from "./PmApprovalDetails";
import { toast } from "sonner";

export function PmProjectApprovalsPanel({
  workspaceId,
  projectId,
  approvals,
  onRefresh,
}: {
  workspaceId: string;
  projectId: string;
  approvals: DesignApprovalItem[];
  onRefresh: () => void;
}) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [revisionId, setRevisionId] = useState<string | null>(null);
  const [revisionNote, setRevisionNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function invalidateAll() {
    await queryClient.invalidateQueries({ queryKey: ["design-approvals", workspaceId] });
    onRefresh();
  }

  async function quickApprove(approvalId: string) {
    setBusyId(approvalId);
    try {
      await api.designApprovals.approve(workspaceId, approvalId, {});
      toast.success("Approved");
      await invalidateAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusyId(null);
    }
  }

  async function quickRevision(approvalId: string) {
    if (!revisionNote.trim()) {
      toast.error("Revision instructions required");
      return;
    }
    setBusyId(approvalId);
    try {
      await api.designApprovals.requestRevision(workspaceId, approvalId, {
        instructions: revisionNote,
      });
      toast.success("Revision requested");
      setRevisionId(null);
      setRevisionNote("");
      await invalidateAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusyId(null);
    }
  }

  if (approvals.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No pending submissions for this project. Completed work from designers, social, and
        marketing will appear here when submitted.
      </p>
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {approvals.map((a) => (
          <li key={a.id} className="rounded-lg border border-border p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium text-sm">{a.title ?? a.subjectType}</p>
                <p className="text-xs text-muted-foreground">
                  {a.creatorName ? `By ${a.creatorName}` : null}
                  {a.createdAt ? ` · ${format(new Date(a.createdAt), "PPp")}` : ""}
                </p>
                {a.description ? (
                  <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{a.description}</p>
                ) : null}
              </div>
              <ApprovalStatusBadge status={a.status} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" disabled={busyId === a.id} onClick={() => quickApprove(a.id)}>
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setRevisionId(revisionId === a.id ? null : a.id);
                  setRevisionNote("");
                }}
              >
                Request revision
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelectedId(a.id)}>
                Details
              </Button>
            </div>
            {revisionId === a.id ? (
              <div className="mt-3 space-y-2">
                <Textarea
                  placeholder="What needs to change?"
                  value={revisionNote}
                  onChange={(e) => setRevisionNote(e.target.value)}
                  rows={2}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busyId === a.id}
                  onClick={() => quickRevision(a.id)}
                >
                  Send revision request
                </Button>
              </div>
            ) : null}
            {(a.files?.length ?? 0) > 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {a.files!.length} attached file{a.files!.length === 1 ? "" : "s"}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <PmApprovalDetails
        workspaceId={workspaceId}
        approvalId={selectedId}
        open={Boolean(selectedId)}
        onClose={() => {
          setSelectedId(null);
          void invalidateAll();
        }}
      />
    </>
  );
}
