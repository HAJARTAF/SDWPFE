import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GripVertical, Search } from "lucide-react";
import { api, type DesignBoard, type DesignTask } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { useDesignAgency } from "@/modules/design/useDesignAgency";
import { usePmHub } from "@/modules/design/usePmHub";
import type { WorkspaceRole } from "@/lib/api";
import { cn } from "@/lib/utils";

const EMPTY_BOARD: DesignBoard = {
  project: { id: "", name: "", clientName: "" },
  lists: [],
  tasksByList: {},
};

export function DesignKanban({
  workspaceId,
  projectId: initialProjectId,
  role,
  usePmApi = false,
}: {
  workspaceId?: string;
  projectId?: string;
  role: WorkspaceRole | "tenant-admin";
  /** Use /design/pm APIs (no demo seed) for project manager workspace */
  usePmApi?: boolean;
}) {
  const agency = useDesignAgency(workspaceId, role);
  const pm = usePmHub(workspaceId);
  const hub = usePmApi ? pm.hub : agency.hub;
  const isOffline = usePmApi ? pm.isOffline : agency.isOffline;
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState(initialProjectId ?? hub.projects[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverListId, setDragOverListId] = useState<string | null>(null);

  useEffect(() => {
    if (initialProjectId) setProjectId(initialProjectId);
    else if (!projectId && hub.projects[0]?.id) setProjectId(hub.projects[0].id);
  }, [initialProjectId, hub.projects, projectId]);

  const boardQuery = useQuery({
    queryKey: ["design-board", workspaceId, projectId, usePmApi],
    queryFn: () =>
      usePmApi
        ? api.designPm.getKanban(workspaceId!, projectId!)
        : api.designAgency.getBoard(workspaceId!, projectId!),
    enabled: Boolean(workspaceId && projectId && !isOffline),
    retry: false,
  });

  const board: DesignBoard | null = !projectId
    ? null
    : boardQuery.isError || isOffline || !boardQuery.data
      ? EMPTY_BOARD
      : boardQuery.data;

  const filtered = useMemo(() => {
    if (!board) return {};
    const q = search.trim().toLowerCase();
    if (!q) return board.tasksByList;
    const out: Record<string, DesignTask[]> = {};
    for (const [lid, tasks] of Object.entries(board.tasksByList)) {
      out[lid] = tasks.filter((t) => t.title.toLowerCase().includes(q));
    }
    return out;
  }, [board, search]);

  async function handleDrop(listId: string, statusGroup: string) {
    if (!dragTaskId || isOffline || !workspaceId) return;
    if (usePmApi) {
      await api.designPm.moveTask(workspaceId, dragTaskId, { listId, status: statusGroup });
    } else {
      await api.designAgency.moveTask(workspaceId, dragTaskId, { listId, status: statusGroup });
    }
    await queryClient.invalidateQueries({ queryKey: ["design-board", workspaceId, projectId] });
    setDragTaskId(null);
    setDragOverListId(null);
  }

  if (!hub.projects.length) {
    return (
      <EmptyState
        title="No creative projects yet"
        description="Create a project from Creative Projects to open the kanban board."
      />
    );
  }

  if (!board || !board.lists.length) {
    return (
      <div className="space-y-4">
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
        <EmptyState
          title="Board is empty"
          description={
            boardQuery.isLoading
              ? "Loading board…"
              : "Add lists and tasks in this project to see them on the kanban."
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Kanban</h1>
          <p className="text-sm text-muted-foreground">
            {board.project.name} — drag cards between columns
          </p>
        </div>
        <div className="flex gap-2">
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
              placeholder="Filter…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-44 pl-8"
            />
          </div>
        </div>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-4">
        {board.lists.map((col) => {
          const cards = filtered[col.id] ?? [];
          return (
            <div
              key={col.id}
              className={cn(
                "flex w-72 shrink-0 flex-col rounded-xl border border-border bg-muted/20 transition-all",
                dragOverListId === col.id && "ring-2 ring-[var(--sector-primary)]",
              )}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverListId(col.id);
              }}
              onDragLeave={() => setDragOverListId(null)}
              onDrop={() => void handleDrop(col.id, col.statusGroup)}
            >
              <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
                <h3 className="text-sm font-semibold">{col.name}</h3>
                <Badge variant="secondary" className="h-5 px-2 text-[10px]">
                  {cards.length}
                </Badge>
              </div>
              <div className="flex min-h-[100px] flex-col gap-2 p-2">
                {cards.map((card) => (
                  <div
                    key={card.id}
                    draggable={!isOffline}
                    onDragStart={() => setDragTaskId(card.id)}
                    onDragEnd={() => {
                      setDragTaskId(null);
                      setDragOverListId(null);
                    }}
                    className={cn(
                      "cursor-grab rounded-lg border bg-card p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md",
                      dragTaskId === card.id && "opacity-50",
                    )}
                  >
                    <div className="flex gap-2">
                      <GripVertical className="h-4 w-4 text-muted-foreground" />
                      <p className="text-sm font-medium">{card.title}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
