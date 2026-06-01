import { useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export function WorkflowEntryComments({
  workspaceId,
  entryId,
  onPosted,
}: {
  workspaceId: string;
  entryId: string;
  onPosted?: () => void;
}) {
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!body.trim()) return;
    setSaving(true);
    try {
      await api.designWorkflow.postComment(workspaceId, { entryId, body: body.trim() });
      toast.success("Comment posted");
      setBody("");
      onPosted?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to post comment");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3 space-y-2 border-t pt-3">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={2}
        placeholder="Leave feedback or instructions…"
        className="text-sm"
      />
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={saving}
        onClick={() => void submit()}
      >
        {saving ? "Posting…" : "Comment"}
      </Button>
    </div>
  );
}
