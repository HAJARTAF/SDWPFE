import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { api, type DesignPmComment } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export function PmTaskCommentSection({
  workspaceId,
  projectId,
  taskId,
  comments,
  onPosted,
}: {
  workspaceId: string;
  projectId: string;
  taskId?: string;
  comments: DesignPmComment[];
  onPosted: () => void;
}) {
  const [body, setBody] = useState("");
  const filtered = taskId
    ? comments.filter((c) => c.taskId === taskId)
    : comments.filter((c) => !c.taskId);

  const postMutation = useMutation({
    mutationFn: (text: string) =>
      api.designPm.postComment(workspaceId, {
        projectId,
        taskId,
        body: text,
        context: taskId ? "task" : "project",
      }),
    onSuccess: () => {
      setBody("");
      toast.success("Comment posted");
      onPosted();
    },
    onError: (e: Error) => toast.error(e.message || "Could not post comment"),
  });

  return (
    <div className="space-y-3">
      <Textarea
        placeholder={taskId ? "Comment on this task…" : "Project comment…"}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
      />
      <Button
        size="sm"
        disabled={!body.trim() || postMutation.isPending}
        onClick={() => postMutation.mutate(body.trim())}
      >
        {postMutation.isPending ? "Posting…" : "Post comment"}
      </Button>
      <ul className="max-h-48 space-y-2 overflow-y-auto">
        {filtered.length === 0 ? (
          <li className="text-sm text-muted-foreground">No comments yet.</li>
        ) : (
          filtered.map((c) => (
            <li
              key={c.id}
              className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm"
            >
              <p className="font-medium text-xs text-muted-foreground">
                {(c as DesignPmComment & { authorName?: string }).authorName ?? "Member"}
                {c.createdAt ? ` · ${format(new Date(c.createdAt), "MMM d, h:mm a")}` : ""}
              </p>
              <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
