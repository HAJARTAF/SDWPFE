import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { GitBranch, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/dashboard/widgets";
import { api, type GraphicDesignerHub } from "@/lib/api";
import { toast } from "sonner";

const STATUS_STYLES: Record<string, string> = {
  needs_revision: "bg-orange-500/15 text-orange-800",
  approved: "bg-emerald-500/15 text-emerald-800",
  comment: "bg-slate-500/15 text-slate-700",
  pending: "bg-amber-500/15 text-amber-800",
};

export function GdFeedback({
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
  const [tab, setTab] = useState<"all" | "pm" | "marketing" | "revisions">("all");
  const [reply, setReply] = useState("");
  const [activeRev, setActiveRev] = useState(hub.revisions[0]?.id ?? "");

  const addComment = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.graphicDesigner.addFeedback(workspaceId!, body),
    onSuccess: () => {
      toast.success("Réponse envoyée");
      setReply("");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const feed = hub.feedbackFeed ?? [];
  const filteredFeed = feed.filter((f) => {
    if (tab === "pm") return f.sourceLabel === "PM";
    if (tab === "marketing") return f.sourceLabel === "Marketing";
    if (tab === "revisions") return Boolean(f.revisionId);
    return true;
  });

  const rev = hub.revisions.find((r) => r.id === activeRev);

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h1 className="text-2xl font-semibold">Feedback</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Commentaires PM, corrections marketing, validations et fils de révision.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "Tout"],
            ["pm", "PM"],
            ["marketing", "Marketing"],
            ["revisions", "Révisions"],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? "default" : "outline"}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Fil de révisions" subtitle={`${hub.revisions.length} actif(s)`}>
          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {hub.revisions.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setActiveRev(r.id)}
                className={`w-full text-left rounded-lg border p-3 text-sm ${
                  activeRev === r.id
                    ? "border-[var(--sector-primary)] bg-[var(--sector-primary)]/5"
                    : "border-border"
                }`}
              >
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 shrink-0" />
                  <span className="font-medium truncate">{r.title}</span>
                </div>
                <Badge variant="outline" className="mt-2 text-[10px] capitalize border-0">
                  {r.status?.replace(/_/g, " ")}
                </Badge>
              </button>
            ))}
            {!hub.revisions.length && (
              <p className="text-sm text-muted-foreground">Aucune révision en cours.</p>
            )}
          </div>
        </Panel>

        <div className="lg:col-span-2 space-y-4">
          {rev && (
            <Panel title={rev.title} subtitle="Détail révision">
              {rev.feedback && (
                <p className="text-sm rounded-lg bg-muted/50 p-3 mb-3">{rev.feedback}</p>
              )}
              <ul className="space-y-2 mb-4">
                {(rev.comments ?? []).map((c) => (
                  <li key={c.id} className="rounded-lg border border-border/60 p-3 text-sm">
                    <p className="text-xs text-muted-foreground mb-1">{c.authorName ?? "Reviewer"}</p>
                    <p>{c.body}</p>
                    {c.changeRequest && (
                      <p className="mt-2 text-xs text-orange-700 bg-orange-500/10 rounded px-2 py-1">
                        {c.changeRequest}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <Textarea
                placeholder="Répondre à cette révision…"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                rows={3}
              />
              <Button
                className="mt-2"
                size="sm"
                disabled={isOffline || !reply.trim()}
                onClick={() =>
                  addComment.mutate({ revisionId: rev.id, taskId: rev.taskId, body: reply })
                }
              >
                Envoyer
              </Button>
            </Panel>
          )}

          <Panel title="Flux de feedback" subtitle={`${filteredFeed.length} message(s)`}>
            <ul className="space-y-3 max-h-[480px] overflow-y-auto">
              {filteredFeed.map((f) => (
                <li key={f.id} className="rounded-lg border border-border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <Badge variant="secondary" className="text-[10px]">
                      {f.sourceLabel}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={`text-[10px] border-0 capitalize ${STATUS_STYLES[f.approvalStatus ?? "comment"] ?? ""}`}
                    >
                      {f.approvalStatus?.replace(/_/g, " ")}
                    </Badge>
                    {f.createdAt && (
                      <span className="text-[10px] text-muted-foreground ml-auto">
                        {format(new Date(f.createdAt), "PPp", { locale: fr })}
                      </span>
                    )}
                  </div>
                  <p className="font-medium text-xs text-muted-foreground">{f.authorName}</p>
                  <p className="mt-1">{f.body}</p>
                  {f.changeRequest && (
                    <p className="mt-2 text-xs text-orange-700">{f.changeRequest}</p>
                  )}
                </li>
              ))}
              {!filteredFeed.length && (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Aucun feedback pour ce filtre.
                </p>
              )}
            </ul>
          </Panel>

          <Panel title="Validations en attente" subtitle="Approvals">
            <ul className="space-y-2">
              {hub.approvals.map((a) => (
                <li
                  key={a.id}
                  className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm"
                >
                  <ShieldCheck className="h-4 w-4 mt-0.5 text-[var(--sector-primary)]" />
                  <div>
                    <p className="font-medium">{a.title}</p>
                    <p className="text-xs text-muted-foreground capitalize mt-0.5">
                      {a.status} · {a.reviewerRole?.replace(/_/g, " ")}
                    </p>
                    {a.notes && <p className="text-xs mt-1">{a.notes}</p>}
                  </div>
                </li>
              ))}
              {!hub.approvals.length && (
                <p className="text-sm text-muted-foreground">Aucune validation.</p>
              )}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
