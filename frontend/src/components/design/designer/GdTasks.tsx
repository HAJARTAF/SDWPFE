import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link } from "@tanstack/react-router";
import { Filter, Play, Ban, Check, MessageSquare, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Panel } from "@/components/dashboard/widgets";
import { api, type DesignerTask, type GraphicDesignerHub } from "@/lib/api";
import { WorkflowBadge, PriorityDot, NEXT_WORKFLOW } from "./designerUtils";
import { toast } from "sonner";

export function GdTasks({
  hub,
  workspaceId,
  sector,
  isOffline,
  onRefresh,
}: {
  hub: GraphicDesignerHub;
  workspaceId?: string;
  sector?: string;
  isOffline: boolean;
  onRefresh: () => void;
}) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<DesignerTask | null>(null);
  const [comment, setComment] = useState("");
  const [blockReason, setBlockReason] = useState("");

  const patch = useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: Record<string, unknown> }) =>
      api.graphicDesigner.updateTask(workspaceId!, taskId, body),
    onSuccess: () => {
      toast.success("Tâche mise à jour");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const postComment = useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: string }) =>
      api.graphicDesigner.addTaskComment(workspaceId!, taskId, { body }),
    onSuccess: () => {
      toast.success("Commentaire envoyé");
      setComment("");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const tasks = hub.tasks.filter((t) => {
    if (filter !== "all" && t.workflowStatus !== filter) return false;
    if (search && !t.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const taskComments = (hub.taskComments ?? []).filter((c) => c.taskId === selected?.id);

  const advance = (task: DesignerTask) => {
    if (isOffline || !workspaceId) return;
    const next = NEXT_WORKFLOW[task.workflowStatus];
    if (!next) return;
    patch.mutate({ taskId: task.id, body: { workflowStatus: next } });
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h1 className="text-2xl font-semibold">Tasks</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Tâches assignées — accepter, produire, bloquer, commenter et soumettre vos livrables.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Input
            placeholder="Rechercher…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
          <Filter className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        </div>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Statut" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous</SelectItem>
            <SelectItem value="pending">En attente</SelectItem>
            <SelectItem value="in_progress">En cours</SelectItem>
            <SelectItem value="blocked">Bloqué</SelectItem>
            <SelectItem value="waiting_feedback">En revue</SelectItem>
            <SelectItem value="revision_required">Révision</SelectItem>
            <SelectItem value="completed">Terminé</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-3">
          {tasks.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelected(t)}
              className={`w-full text-left rounded-xl border p-4 transition-all hover:shadow-md ${
                selected?.id === t.id
                  ? "border-[var(--sector-primary)] ring-1 ring-[var(--sector-primary)]/30"
                  : "border-border"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <PriorityDot priority={t.priority} />
                  <span className="font-medium truncate">{t.title}</span>
                </div>
                <WorkflowBadge status={t.workflowStatus} />
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                {t.categoryLabel} · {t.projectName}
                {t.campaignName ? ` · ${t.campaignName}` : ""}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {t.platform} {t.dimensions ? `· ${t.dimensions}` : ""}
                {t.dueDate ? ` · Échéance ${format(new Date(t.dueDate), "MMM d")}` : ""}
              </p>
            </button>
          ))}
          {!tasks.length && (
            <Panel title="Aucune tâche">
              <p className="text-sm text-muted-foreground">
                Les demandes créatives et briefs marketing apparaîtront ici automatiquement.
              </p>
            </Panel>
          )}
        </div>

        <Panel
          title={selected ? "Détail tâche" : "Sélectionnez une tâche"}
          subtitle={selected?.assignedByName ? `Assignée par ${selected.assignedByName}` : ""}
        >
          {selected ? (
            <div className="space-y-4 text-sm">
              <p className="font-medium text-base">{selected.title}</p>
              <p className="text-muted-foreground">{selected.description || "Pas de description."}</p>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <dt className="text-muted-foreground">Source</dt>
                <dd className="capitalize">{selected.source?.replace(/_/g, " ")}</dd>
                <dt className="text-muted-foreground">Plateforme</dt>
                <dd>{selected.platform || "—"}</dd>
                <dt className="text-muted-foreground">Format</dt>
                <dd>{selected.dimensions || "—"}</dd>
                <dt className="text-muted-foreground">Priorité</dt>
                <dd className="capitalize">{selected.priority}</dd>
              </dl>

              {taskComments.length > 0 && (
                <ul className="space-y-2 border-t pt-3">
                  {taskComments.map((c) => (
                    <li key={c.id} className="rounded-md bg-muted/40 p-2 text-xs">
                      <span className="font-medium">{c.sourceLabel}</span> · {c.authorName}
                      <p className="mt-1">{c.body}</p>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                {selected.workflowStatus === "pending" && (
                  <Button
                    size="sm"
                    disabled={isOffline}
                    onClick={() => patch.mutate({ taskId: selected.id, body: { accept: true } })}
                  >
                    <Check className="h-3 w-3 mr-1" /> Accepter
                  </Button>
                )}
                {selected.workflowStatus === "pending" && (
                  <Button size="sm" variant="secondary" disabled={isOffline} onClick={() => advance(selected)}>
                    <Play className="h-3 w-3 mr-1" /> Démarrer
                  </Button>
                )}
                {["in_progress", "revision_required"].includes(selected.workflowStatus) && (
                  <Button size="sm" variant="secondary" disabled={isOffline} onClick={() => advance(selected)}>
                    Soumettre pour revue
                  </Button>
                )}
                {selected.workflowStatus === "waiting_feedback" && (
                  <Button
                    size="sm"
                    disabled={isOffline}
                    onClick={() =>
                      patch.mutate({ taskId: selected.id, body: { workflowStatus: "completed" } })
                    }
                  >
                    <Check className="h-3 w-3 mr-1" /> Marquer terminé
                  </Button>
                )}
                {selected.workflowStatus === "blocked" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isOffline}
                    onClick={() => patch.mutate({ taskId: selected.id, body: { unblock: true } })}
                  >
                    Reprendre
                  </Button>
                ) : (
                  selected.workflowStatus !== "completed" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isOffline || !blockReason.trim()}
                      onClick={() =>
                        patch.mutate({
                          taskId: selected.id,
                          body: { blocked: true, blockReason },
                        })
                      }
                    >
                      <Ban className="h-3 w-3 mr-1" /> Bloquer
                    </Button>
                  )
                )}
              </div>

              {selected.workflowStatus !== "completed" && selected.workflowStatus !== "blocked" && (
                <Input
                  placeholder="Raison du blocage (si besoin)"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  className="text-xs"
                />
              )}

              <div className="border-t pt-3 space-y-2">
                <p className="text-xs font-medium flex items-center gap-1">
                  <MessageSquare className="h-3 w-3" /> Commentaire
                </p>
                <Textarea
                  rows={2}
                  placeholder="Question ou mise à jour pour le PM / marketing…"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isOffline || !comment.trim()}
                  onClick={() => postComment.mutate({ taskId: selected.id, body: comment })}
                >
                  Publier
                </Button>
              </div>

              {sector && workspaceId && (
                <Link
                  to="/dashboard/$sector"
                  params={{ sector }}
                  search={{ view: "upload-center", ws: workspaceId, taskId: selected.id }}
                  className="inline-flex w-full"
                >
                  <Button size="sm" className="w-full" variant="secondary" type="button">
                    <Upload className="h-3 w-3 mr-1" /> Uploader un livrable
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Cliquez sur une tâche pour voir le brief et les actions.
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}
