import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { GripVertical, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import { useCustomBoard } from "@/modules/custom/useCustomBoard";
import type { CustomTask } from "@/lib/api";
import { CustomCreateTaskSheet } from "./CustomCreateTaskSheet";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { customSectorWriteAllowed } from "@/modules/custom/customWriteAccess";
import { cn } from "@/lib/utils";

const PRIORITY_COLORS: Record<string, string> = {
  urgent: "border-red-500/50 bg-red-500/5",
  high: "border-orange-500/50 bg-orange-500/5",
  medium: "border-amber-500/40 bg-amber-500/5",
  low: "border-border",
};

export function CustomKanban({
  workspaceId,
  sector,
  projectId: initialProjectId,
  workspaceContext,
  previewRole,
}: {
  workspaceId?: string;
  sector: string;
  projectId?: string;
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const queryClient = useQueryClient();
  const { hub, isOffline } = useCustomProductivity(workspaceId);
  const [projectId, setProjectId] = useState(initialProjectId ?? hub.projects[0]?.id ?? "");

  useEffect(() => {
    if (initialProjectId) setProjectId(initialProjectId);
    else if (!projectId && hub.projects[0]?.id) setProjectId(hub.projects[0].id);
  }, [initialProjectId, hub.projects, projectId]);
  const [search, setSearch] = useState("");
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverListId, setDragOverListId] = useState<string | null>(null);
  const [taskSheet, setTaskSheet] = useState<{
    listId: string;
    status: string;
    columnName: string;
  } | null>(null);

  const canMutateBoard = customSectorWriteAllowed(workspaceContext, previewRole, "tasksWrite");

  const { board, isLoading, moveTask } = useCustomBoard(
    workspaceId,
    projectId || undefined,
    isOffline,
  );

  const filteredTasksByList = useMemo(() => {
    if (!board) return {};
    const q = search.trim().toLowerCase();
    if (!q) return board.tasksByList;
    const out: Record<string, CustomTask[]> = {};
    for (const [listId, tasks] of Object.entries(board.tasksByList)) {
      out[listId] = tasks.filter(
        (t) =>
          t.title.toLowerCase().includes(q) || t.labels?.some((l) => l.toLowerCase().includes(q)),
      );
    }
    return out;
  }, [board, search]);

  async function handleDrop(listId: string, statusGroup: string) {
    if (!dragTaskId || isOffline || !workspaceId || !canMutateBoard) {
      setDragTaskId(null);
      setDragOverListId(null);
      return;
    }
    const tasks = filteredTasksByList[listId] ?? [];
    await moveTask(dragTaskId, { listId, order: tasks.length, status: statusGroup });
    setDragTaskId(null);
    setDragOverListId(null);
  }

  const boardReady = Boolean(board?.project?.id && board.lists.length > 0);

  if (isLoading && !boardReady) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading board…</p>;
  }

  if (!boardReady || !board) {
    return (
      <div className="rounded-xl border border-dashed border-border py-16 text-center">
        <p className="text-muted-foreground">Create a project to open the Kanban board.</p>
        <Link
          to="/dashboard/$sector"
          params={{ sector }}
          search={{ view: "projects", ws: workspaceId }}
          className="mt-3 inline-block text-sm font-medium text-[var(--sector-primary)]"
        >
          Go to Projects →
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-5 animate-in fade-in duration-300">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Kanban</h1>
            <p className="text-sm text-muted-foreground">
              Drag cards between columns — smooth, premium workflow
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="h-9 rounded-md border border-border bg-background px-3 text-sm"
            >
              {hub.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Filter tasks…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-48 pl-8"
              />
            </div>
          </div>
        </div>

        <div className="flex gap-4 overflow-x-auto pb-4">
          {board.lists.map((col) => {
            const cards = filteredTasksByList[col.id] ?? [];
            const isOver = dragOverListId === col.id;
            return (
              <div
                key={col.id}
                className={cn(
                  "flex w-72 shrink-0 flex-col rounded-xl border border-border bg-muted/20 transition-all duration-200",
                  isOver &&
                    "border-[var(--sector-primary)] shadow-lg ring-2 ring-[var(--sector-primary)]/20",
                )}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverListId(col.id);
                }}
                onDragLeave={() => setDragOverListId(null)}
                onDrop={() => void handleDrop(col.id, col.statusGroup)}
              >
                <div className="flex items-center justify-between border-b border-border/60 px-3 py-2.5">
                  <h3 className="text-sm font-semibold">{col.name}</h3>
                  <Badge variant="secondary" className="h-5 px-2 text-[10px]">
                    {cards.length}
                  </Badge>
                </div>
                <div className="flex min-h-[120px] flex-1 flex-col gap-2 p-2">
                  {cards.map((card) => (
                    <div
                      key={card.id}
                      draggable={!isOffline && canMutateBoard}
                      onDragStart={() => setDragTaskId(card.id)}
                      onDragEnd={() => {
                        setDragTaskId(null);
                        setDragOverListId(null);
                      }}
                      className={cn(
                        "group cursor-grab rounded-lg border bg-card p-3 shadow-sm transition-all duration-200",
                        "hover:-translate-y-0.5 hover:shadow-md active:cursor-grabbing",
                        PRIORITY_COLORS[card.priority] ?? PRIORITY_COLORS.low,
                        dragTaskId === card.id && "opacity-50 scale-[0.98]",
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium leading-snug">{card.title}</p>
                          {card.description ? (
                            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                              {card.description}
                            </p>
                          ) : null}
                          <div className="mt-2 flex flex-wrap items-center gap-1">
                            {card.priority && card.priority !== "medium" ? (
                              <Badge
                                variant="secondary"
                                className="h-5 px-1.5 text-[10px] capitalize"
                              >
                                {card.priority}
                              </Badge>
                            ) : null}
                            {card.dueDate ? (
                              <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                                Due {new Date(card.dueDate).toLocaleDateString()}
                              </Badge>
                            ) : null}
                            {card.subtasks?.length ? (
                              <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                                {card.subtasks.filter((s) => s.done).length}/{card.subtasks.length}{" "}
                                subtasks
                              </Badge>
                            ) : null}
                          </div>
                          {card.labels?.length ? (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {card.labels.map((tag) => (
                                <Badge
                                  key={tag}
                                  variant="outline"
                                  className="h-5 px-1.5 text-[10px]"
                                >
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                  {!isOffline && workspaceId && canMutateBoard ? (
                    <button
                      type="button"
                      className="rounded-md border border-dashed border-border py-2 text-xs text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTaskSheet({
                          listId: col.id,
                          status: col.statusGroup,
                          columnName: col.name,
                        });
                      }}
                    >
                      + Add task
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {workspaceId && boardReady && board && taskSheet && canMutateBoard ? (
        <CustomCreateTaskSheet
          workspaceId={workspaceId}
          projectId={board.project.id}
          listId={taskSheet.listId}
          columnName={taskSheet.columnName}
          defaultStatus={taskSheet.status}
          open
          onOpenChange={(o) => {
            if (!o) setTaskSheet(null);
          }}
          onCreated={() => {
            void queryClient.invalidateQueries({
              queryKey: ["custom-productivity-board", workspaceId, projectId],
            });
          }}
        />
      ) : null}
    </>
  );
}
