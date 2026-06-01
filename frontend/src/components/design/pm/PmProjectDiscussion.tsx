import { useState } from "react";
import { format } from "date-fns";
import { useMutation } from "@tanstack/react-query";
import { api, type DesignPmDiscussionMessage, type DesignPmProjectDiscussion } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Pin, Trash2 } from "lucide-react";

export function PmProjectDiscussion({
  workspaceId,
  projectId,
  discussion,
  members,
  onRefresh,
}: {
  workspaceId: string;
  projectId: string;
  discussion: DesignPmProjectDiscussion | null | undefined;
  members: Array<{ userId: string; name: string }>;
  onRefresh: () => void;
}) {
  const [content, setContent] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);

  const postMutation = useMutation({
    mutationFn: () =>
      api.designPm.postProjectDiscussion(workspaceId, projectId, {
        content,
        parentMessageId: replyTo ?? undefined,
      }),
    onSuccess: () => {
      setContent("");
      setReplyTo(null);
      toast.success("Message sent");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message || "Could not send message"),
  });

  const pinMutation = useMutation({
    mutationFn: ({ messageId, pinned }: { messageId: string; pinned: boolean }) =>
      api.designPm.pinProjectDiscussion(workspaceId, projectId, messageId, pinned),
    onSuccess: () => onRefresh(),
    onError: (e: Error) => toast.error(e.message || "Could not update pin"),
  });

  const deleteMutation = useMutation({
    mutationFn: (messageId: string) =>
      api.designPm.deleteProjectDiscussion(workspaceId, projectId, messageId),
    onSuccess: () => {
      toast.success("Message removed");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message || "Could not delete"),
  });

  const messages = discussion?.messages ?? [];
  const topLevel = messages.filter((m) => !m.parentMessageId);
  const repliesByParent = messages.reduce<Record<string, DesignPmDiscussionMessage[]>>((acc, m) => {
    if (!m.parentMessageId) return acc;
    const key = m.parentMessageId;
    if (!acc[key]) acc[key] = [];
    acc[key].push(m);
    return acc;
  }, {});

  function renderMessage(m: DesignPmDiscussionMessage, depth = 0) {
    const replies = repliesByParent[m.id] ?? [];
    return (
      <li key={m.id} className={depth > 0 ? "ml-4 border-l-2 border-border pl-3" : undefined}>
        <div
          className={`rounded-lg border px-3 py-2 text-sm ${
            m.pinned ? "border-amber-500/50 bg-amber-500/5" : "border-border bg-muted/20"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              {m.senderName ?? "Member"}
              {m.createdAt ? ` · ${format(new Date(m.createdAt), "MMM d, h:mm a")}` : ""}
              {m.pinned ? (
                <Badge variant="outline" className="ml-2 text-[10px]">
                  Pinned
                </Badge>
              ) : null}
            </p>
            <div className="flex gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title={m.pinned ? "Unpin" : "Pin"}
                onClick={() => pinMutation.mutate({ messageId: m.id, pinned: !m.pinned })}
              >
                <Pin className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-destructive"
                title="Remove"
                onClick={() => deleteMutation.mutate(m.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <p className="mt-1 whitespace-pre-wrap">{m.content}</p>
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 text-xs"
            onClick={() => setReplyTo(m.id)}
          >
            Reply
          </Button>
        </div>
        {replies.length > 0 ? (
          <ul className="mt-2 space-y-2">{replies.map((r) => renderMessage(r, depth + 1))}</ul>
        ) : null}
      </li>
    );
  }

  return (
    <div className="space-y-4">
      {replyTo ? (
        <p className="text-xs text-muted-foreground">
          Replying to message ·{" "}
          <button type="button" className="underline" onClick={() => setReplyTo(null)}>
            cancel
          </button>
        </p>
      ) : null}
      <Textarea
        placeholder="Message the team… Use @ in notes to mention (IDs from roster)."
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={3}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={!content.trim() || postMutation.isPending}
          onClick={() => postMutation.mutate()}
        >
          {postMutation.isPending ? "Sending…" : "Send"}
        </Button>
        {members.length > 0 ? (
          <span className="self-center text-xs text-muted-foreground">
            {members.length} participant{members.length === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
      <ul className="max-h-[360px] space-y-3 overflow-y-auto">
        {topLevel.length === 0 ? (
          <li className="text-sm text-muted-foreground">No discussion yet. Start the thread.</li>
        ) : (
          topLevel.map((m) => renderMessage(m))
        )}
      </ul>
    </div>
  );
}
