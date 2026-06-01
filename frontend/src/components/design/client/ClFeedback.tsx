import { ClientApprovalReview } from "../approvals/ClientApprovalReview";

export function ClFeedback({ workspaceId }: { workspaceId?: string }) {
  return (
    <div className="space-y-2">
      <ClientApprovalReview workspaceId={workspaceId} />
    </div>
  );
}
