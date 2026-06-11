import { useMemo, useState, type DragEvent } from "react";
import { format } from "date-fns";
import { GripVertical, MessageSquare } from "lucide-react";
import type { StartupTask } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { StartupProjectMeta } from "./StartupProjectBar";
import {
  TASK_KANBAN_COLUMNS,
  priorityTone,
  statusLabel,
  type TaskStatus,
} from "@/modules/startup/taskConstants";
import { cn } from "@/lib/utils";

const COLUMN_ACCENT: Record<string, string> = {
  todo: "border-t-blue-500",
  in_progress: "border-t-amber-500",
  done: "border-t-emerald-500",
};

function KanbanTaskCard({
  task,
  saving,
  canDrag,
  commentCount,
  selected,
  onSelect,
}: {
  task: StartupTask;
  saving: boolean;
  canDrag: boolean;
  commentCount: number;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <div
      draggable={canDrag && !saving}
      onDragStart={(e) => {
        if (!canDrag || saving) return;
        e.dataTransfer.setData("text/task-id", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "w-full rounded-lg border bg-card p-3 text-left text-sm shadow-sm transition-all",
        selected ? "border-[var(--sector-primary)] ring-1 ring-[var(--sector-primary)]/30" : "border-border",
        canDrag && !saving && "cursor-grab active:cursor-grabbing hover:shadow-md",
      )}
    >
      <div className="flex items-start gap-2">
        {canDrag ? (
          <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/40" />
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-medium leading-snug">{task.title}</p>
            <span
              className={cn(
                "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium uppercase",
                priorityTone(task.priority),
              )}
            >
              {task.priority ?? "medium"}
            </span>
          </div>
          <StartupProjectMeta projectId={task.projectId} className="mt-1" />
          {task.description ? (
            <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground whitespace-pre-wrap">
              {task.description}
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <span className="capitalize">{task.taskType ?? "feature"}</span>
            {task.assignee?.name ? <span>· {task.assignee.name}</span> : null}
            {commentCount > 0 ? (
              <span className="inline-flex items-center gap-0.5">
                · <MessageSquare className="h-3 w-3" /> {commentCount}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function StartupTaskKanban({
  tasks,
  saving,
  canDragTask,
  canCommentOnTask,
  selectedTaskId,
  onSelectTask,
  onMoveTask,
  onAddComment,
}: {
  tasks: StartupTask[];
  saving: boolean;
  canDragTask: (task: StartupTask) => boolean;
  canCommentOnTask: (task: StartupTask) => boolean;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string | null) => void;
  onMoveTask: (taskId: string, status: TaskStatus) => void;
  onAddComment: (taskId: string, body: string) => Promise<void>;
}) {
  const [dragColumn, setDragColumn] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentSaving, setCommentSaving] = useState(false);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId],
  );

  const tasksByColumn = useMemo(() => {
    const map = new Map<string, StartupTask[]>();
    for (const col of TASK_KANBAN_COLUMNS) {
      map.set(
        col.id,
        tasks.filter((t) => (col.statuses as readonly string[]).includes(t.status)),
      );
    }
    return map;
  }, [tasks]);

  function handleDrop(columnId: string, e: DragEvent) {
    e.preventDefault();
    setDragColumn(null);
    const taskId = e.dataTransfer.getData("text/task-id");
    const col = TASK_KANBAN_COLUMNS.find((c) => c.id === columnId);
    if (taskId && col) onMoveTask(taskId, col.dropStatus);
  }

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTask || !commentDraft.trim()) return;
    setCommentSaving(true);
    try {
      await onAddComment(selectedTask.id, commentDraft.trim());
      setCommentDraft("");
    } finally {
      setCommentSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Drag cards between columns to update status — changes sync to sprints, roadmap KPIs, and
        your team leader&apos;s dashboard.
      </p>

      <div className="flex gap-3 overflow-x-auto pb-2">
        {TASK_KANBAN_COLUMNS.map((col) => {
          const columnTasks = tasksByColumn.get(col.id) ?? [];
          return (
            <div
              key={col.id}
              className={cn(
                "flex min-h-[360px] min-w-[260px] flex-1 flex-col rounded-xl border border-border bg-muted/20 border-t-4",
                COLUMN_ACCENT[col.id],
                dragColumn === col.id && "ring-2 ring-[var(--sector-primary)]/40 bg-[var(--sector-primary)]/5",
              )}
              onDragOver={(e) => {
                e.preventDefault();
                setDragColumn(col.id);
              }}
              onDragLeave={() => setDragColumn(null)}
              onDrop={(e) => handleDrop(col.id, e)}
            >
              <div className="flex items-center justify-between border-b border-border/60 px-3 py-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide">{col.label}</p>
                <span className="rounded-full bg-background px-2 py-0.5 text-[10px] font-medium tabular-nums">
                  {columnTasks.length}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-2">
                {columnTasks.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">Drop tasks here</p>
                ) : (
                  columnTasks.map((task) => (
                    <KanbanTaskCard
                      key={task.id}
                      task={task}
                      saving={saving}
                      canDrag={canDragTask(task)}
                      commentCount={task.comments?.length ?? 0}
                      selected={selectedTaskId === task.id}
                      onSelect={() =>
                        onSelectTask(selectedTaskId === task.id ? null : task.id)
                      }
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {selectedTask ? (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">{selectedTask.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground capitalize">
                {statusLabel(selectedTask.status)} · {selectedTask.priority ?? "medium"} ·{" "}
                {selectedTask.taskType ?? "feature"}
              </p>
            </div>
            <Button type="button" size="sm" variant="ghost" onClick={() => onSelectTask(null)}>
              Close
            </Button>
          </div>
          {selectedTask.description ? (
            <p className="mt-3 text-sm text-muted-foreground whitespace-pre-wrap">
              {selectedTask.description}
            </p>
          ) : null}

          <div className="mt-4 border-t border-border pt-4">
            <p className="mb-3 text-sm font-medium">Comments</p>
            {(selectedTask.comments?.length ?? 0) === 0 ? (
              <p className="mb-3 text-xs text-muted-foreground">No comments yet.</p>
            ) : (
              <ul className="mb-4 max-h-48 space-y-2 overflow-y-auto">
                {selectedTask.comments?.map((c) => (
                  <li key={c.id ?? `${c.createdAt}-${c.body.slice(0, 20)}`} className="rounded-md bg-muted/40 px-3 py-2 text-sm">
                    <p className="text-xs font-medium text-foreground">
                      {c.author?.name ?? "Team member"}
                      {c.createdAt ? (
                        <span className="ml-2 font-normal text-muted-foreground">
                          {format(new Date(c.createdAt), "MMM d, HH:mm")}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{c.body}</p>
                  </li>
                ))}
              </ul>
            )}
            {selectedTask && canCommentOnTask(selectedTask) ? (
              <form onSubmit={(e) => void submitComment(e)} className="space-y-2">
                <Textarea
                  rows={2}
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder="Add a comment for your team leader…"
                  disabled={commentSaving}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={commentSaving || !commentDraft.trim()}
                >
                  {commentSaving ? "Posting…" : "Post comment"}
                </Button>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
