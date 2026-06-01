import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Plus } from "lucide-react";
import { api, type CustomTask } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/dashboard/widgets";
import { useCustomProductivity } from "@/modules/custom/useCustomProductivity";
import type { WorkspaceRole } from "@/lib/api";
import type { WorkspaceContext } from "@/lib/workspaceAccess";
import { customSectorWriteAllowed } from "@/modules/custom/customWriteAccess";
import { cn } from "@/lib/utils";

const STATUS_LABELS: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "Review",
  done: "Done",
};

export function CustomTasks({
  workspaceId,
  mode = "all",
  workspaceContext,
  previewRole,
}: {
  workspaceId?: string;
  mode?: "all" | "my-tasks";
  workspaceContext?: WorkspaceContext;
  previewRole?: WorkspaceRole;
}) {
  const { hub, isOffline, isLoading: hubLoading } = useCustomProductivity(workspaceId);
  const canCreateTasks = customSectorWriteAllowed(workspaceContext, previewRole, "tasksWrite");
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const tasksQuery = useQuery({
    queryKey: ["custom-tasks", workspaceId, filter, mode],
    queryFn: () =>
      api.customProductivity.listTasks(workspaceId!, {
        status: filter === "all" ? undefined : filter,
        mine: mode === "my-tasks" ? "assigned" : undefined,
      }),
    enabled: Boolean(workspaceId && !isOffline),
    retry: false,
  });

  const personalQuery = useQuery({
    queryKey: ["custom-tasks-personal", workspaceId],
    queryFn: () => api.customProductivity.listTasks(workspaceId!, { mine: "personal" }),
    enabled: Boolean(workspaceId && !isOffline && mode === "my-tasks"),
  });

  const tasks: CustomTask[] = useMemo(() => {
    if (isOffline) return hub.recentTasks ?? [];
    if (mode === "my-tasks") {
      const assigned = tasksQuery.data?.tasks ?? [];
      const personal = personalQuery.data?.tasks ?? [];
      const byId = new Map<string, CustomTask>();
      for (const t of [...assigned, ...personal]) byId.set(t.id, t);
      return [...byId.values()];
    }
    return tasksQuery.data?.tasks ?? [];
  }, [isOffline, hub.recentTasks, tasksQuery.data, personalQuery.data, mode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter((t) => t.title.toLowerCase().includes(q));
  }, [tasks, search]);

  if (hubLoading) {
    return <p className="animate-pulse text-sm text-muted-foreground">Loading tasks…</p>;
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === "my-tasks" ? "My tasks" : "Tasks"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {mode === "my-tasks"
              ? "Assigned work and personal tasks you created."
              : "All workspace tasks with filters."}
          </p>
          <p className="text-sm text-muted-foreground">
            Subtasks, priorities, labels, deadlines, and assignees
          </p>
        </div>
        {!isOffline && workspaceId && canCreateTasks ? (
          <Button
            size="sm"
            style={{ background: "var(--sector-primary)", color: "var(--sector-primary-fg)" }}
            onClick={async () => {
              const projectId = hub.projects[0]?.id;
              if (!projectId) return;
              const title = window.prompt("Task title");
              if (!title?.trim()) return;
              await api.customProductivity.createTask(workspaceId, {
                projectId,
                title: title.trim(),
                status: "todo",
              });
              void tasksQuery.refetch();
            }}
          >
            <Plus className="mr-2 h-4 w-4" /> New task
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="Search tasks…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <div className="flex gap-1 rounded-lg border border-border p-1">
          {["all", "todo", "in_progress", "review", "done"].map((s) => (
            <Button
              key={s}
              size="sm"
              variant={filter === s ? "default" : "ghost"}
              className={cn(
                "capitalize",
                filter === s && "bg-[var(--sector-primary)] text-[var(--sector-primary-fg)]",
              )}
              onClick={() => setFilter(s)}
            >
              {s === "all" ? "All" : STATUS_LABELS[s]}
            </Button>
          ))}
        </div>
      </div>

      <Panel title={`${filtered.length} tasks`} subtitle="Across all projects">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No tasks match your filters.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t.title}</p>
                  {t.description ? (
                    <p className="text-xs text-muted-foreground line-clamp-1">{t.description}</p>
                  ) : null}
                  {t.subtasks?.length ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t.subtasks.filter((s) => s.done).length}/{t.subtasks.length} subtasks done
                    </p>
                  ) : null}
                </div>
                <Badge variant="outline" className="capitalize">
                  {STATUS_LABELS[t.status] ?? t.status}
                </Badge>
                <Badge
                  variant="secondary"
                  className={cn(
                    t.priority === "urgent" && "bg-red-500/10 text-red-600",
                    t.priority === "high" && "bg-orange-500/10 text-orange-600",
                  )}
                >
                  {t.priority}
                </Badge>
                {t.dueDate ? (
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(t.dueDate), "MMM d")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
