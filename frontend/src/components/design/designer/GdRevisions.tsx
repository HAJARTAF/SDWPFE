import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { MessageSquare, GitBranch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/dashboard/widgets";
import { api, type GraphicDesignerHub } from "@/lib/api";
import { toast } from "sonner";

const REVISION_STYLES: Record<string, string> = {
  needs_revision: "bg-orange-500/15 text-orange-800",
  minor_changes: "bg-amber-500/15 text-amber-800",
  in_review: "bg-blue-500/15 text-blue-800",
  final_approved: "bg-emerald-500/15 text-emerald-800",
  approved: "bg-emerald-500/15 text-emerald-800",
  rejected: "bg-red-500/15 text-red-800",
};

export function GdRevisions({
  hub,
  workspaceId,
  isOffline,
  onRefresh,
}: {
  hub: GraphicDesignerHub;
  workspaceId?: string;
  isOffline: boolean;
  onRefresh: () => void;
}) {
  const [reply, setReply] = useState("");
  const [activeRev, setActiveRev] = useState(hub.revisions[0]?.id ?? "");

  const addComment = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.graphicDesigner.addFeedback(workspaceId!, body),
    onSuccess: () => {
      toast.success("Reply sent");
      setReply("");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rev = hub.revisions.find((r) => r.id === activeRev) ?? hub.revisions[0];

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h1 className="text-2xl font-semibold">Revisions & Feedback</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Comments from Social Media, Marketing & clients — respond and iterate.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-2 lg:col-span-1">
          {hub.revisions.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setActiveRev(r.id)}
              className={`w-full text-left rounded-lg border p-3 text-sm transition-colors ${
                activeRev === r.id
                  ? "border-[var(--sector-primary)] bg-[var(--sector-primary)]/5"
                  : "border-border"
              }`}
            >
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 shrink-0" />
                <span className="font-medium truncate">{r.title}</span>
              </div>
              <Badge
                variant="outline"
                className={`mt-2 text-[10px] border-0 ${REVISION_STYLES[r.status] ?? ""}`}
              >
                {r.status?.replace(/_/g, " ")}
              </Badge>
            </button>
          ))}
          {!hub.revisions.length && (
            <p className="text-sm text-muted-foreground p-4">No revision threads.</p>
          )}
        </div>

        <div className="lg:col-span-2">
          {rev ? (
            <Panel title={rev.title} subtitle="Feedback thread">
              {rev.feedback && (
                <p className="text-sm rounded-lg bg-muted/50 p-3 mb-4">{rev.feedback}</p>
              )}
              <ul className="space-y-3 mb-4">
                {(rev.comments ?? []).map((c) => (
                  <li key={c.id} className="rounded-lg border border-border/60 p-3 text-sm">
                    <p className="font-medium text-xs text-muted-foreground mb-1">
                      {c.authorName ?? "Reviewer"}
                    </p>
                    <p>{c.body}</p>
                    {c.changeRequest && (
                      <p className="mt-2 text-xs text-orange-700 dark:text-orange-300 bg-orange-500/10 rounded px-2 py-1">
                        Change: {c.changeRequest}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <div className="border-t pt-4">
                <Textarea
                  placeholder="Reply to feedback…"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={3}
                />
                <Button
                  className="mt-2"
                  size="sm"
                  disabled={isOffline || !reply.trim()}
                  onClick={() =>
                    addComment.mutate({
                      revisionId: rev.id,
                      body: reply,
                      approvalStatus: "comment",
                    })
                  }
                >
                  <MessageSquare className="h-3 w-3 mr-1" /> Post reply
                </Button>
              </div>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
