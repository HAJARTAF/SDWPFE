import { useState } from "react";
import { format } from "date-fns";
import { api, type DesignApprovalCommentItem } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export function ApprovalCommentThread({
  workspaceId,
  approvalId,
  comments,
  onPosted,
}: {
  workspaceId: string;
  approvalId: string;
  comments: DesignApprovalCommentItem[];
  onPosted?: () => void;
}) {
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!body.trim()) return;
    setSaving(true);
    try {
      await api.designApprovals.postComment(workspaceId, approvalId, { body: body.trim() });
      toast.success("Comment posted");
      setBody("");
      onPosted?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to post");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-3 max-h-64 overflow-y-auto">
        {comments.length === 0 ? (
          <li className="text-sm text-muted-foreground">No comments yet.</li>
        ) : (
          comments.map((c) => (
            <li key={c.id} className="rounded-lg border px-3 py-2 text-sm">
              <p className="font-medium text-xs text-muted-foreground">
                {c.authorName ?? "User"} ·{" "}
                {c.createdAt ? format(new Date(c.createdAt), "MMM d HH:mm") : ""}
              </p>
              <p className="mt-1">{c.body}</p>
            </li>
          ))
        )}
      </ul>
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        placeholder="Leave feedback, instructions, or @mentions…"
      />
      <Button size="sm" disabled={saving} onClick={() => void submit()}>
        {saving ? "Posting…" : "Add comment"}
      </Button>
    </div>
  );
}
