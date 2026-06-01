import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { api, type DesignPmProjectReview, type DesignTask } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { PmTaskCommentSection } from "./PmTaskCommentSection";

export function PmTaskReviewPanel({
  workspaceId,
  projectId,
  review,
  onRefresh,
}: {
  workspaceId: string;
  projectId: string;
  review: DesignPmProjectReview;
  onRefresh: () => void;
}) {
  const [expandedTask, setExpandedTask] = useState<string | null>(null);
  const [editTask, setEditTask] = useState<DesignTask | null>(null);

  const updateMutation = useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: Record<string, unknown> }) =>
      api.designPm.updateTask(workspaceId, taskId, body),
    onSuccess: () => {
      toast.success("Task updated");
      setEditTask(null);
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (taskId: string) => api.designPm.deleteTask(workspaceId, taskId),
    onSuccess: () => {
      toast.success("Task removed");
      onRefresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const roleGroups = Object.entries(review.tasksByRole ?? {}).filter(([, g]) => g.tasks.length > 0);

  return (
    <div className="space-y-4">
      {roleGroups.length === 0 ? (
        <p className="text-sm text-muted-foreground">No tasks on this project yet.</p>
      ) : (
        roleGroups.map(([key, group]) => (
          <section key={key} className="space-y-2">
            <h4 className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm font-medium">
              {group.label}
              <span className="ml-2 font-normal text-muted-foreground">
                ({group.leadName}) · {group.tasks.length} tasks
              </span>
            </h4>
            <div className="space-y-2 pl-1">
              {group.tasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  expanded={expandedTask === task.id}
                  editing={editTask?.id === task.id}
                  members={review.members}
                  comments={review.comments}
                  workspaceId={workspaceId}
                  projectId={projectId}
                  onToggle={() => setExpandedTask(expandedTask === task.id ? null : task.id)}
                  onEdit={() => setEditTask(task)}
                  onCancelEdit={() => setEditTask(null)}
                  onSave={(body) => updateMutation.mutate({ taskId: task.id, body })}
                  onDelete={() => {
                    if (confirm(`Delete task "${task.title}"?`)) {
                      deleteMutation.mutate(task.id);
                    }
                  }}
                  onRefresh={onRefresh}
                  saving={updateMutation.isPending}
                />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

function TaskCard({
  task,
  expanded,
  editing,
  members,
  comments,
  workspaceId,
  projectId,
  onToggle,
  onEdit,
  onCancelEdit,
  onSave,
  onDelete,
  onRefresh,
  saving,
}: {
  task: DesignTask & {
    assigneeNames?: string[];
    createdByName?: string;
    commentCount?: number;
    activityHistory?: Array<{ id: string; title: string; actorName?: string; createdAt?: string }>;
  };
  expanded: boolean;
  editing: boolean;
  members: DesignPmProjectReview["members"];
  comments: DesignPmProjectReview["comments"];
  workspaceId: string;
  projectId: string;
  onToggle: () => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: (body: Record<string, unknown>) => void;
  onDelete: () => void;
  onRefresh: () => void;
  saving: boolean;
}) {
  const [title, setTitle] = useState(task.title);
  const [status, setStatus] = useState(task.status ?? "todo");
  const [priority, setPriority] = useState(task.priority ?? "medium");
  const [notes, setNotes] = useState((task as DesignTask & { notes?: string }).notes ?? "");

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            className="text-left font-medium hover:underline"
            onClick={onToggle}
          >
            {task.title}
          </button>
          {task.description ? (
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{task.description}</p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge variant="outline" className="capitalize">
              {task.status}
            </Badge>
            <Badge variant="secondary" className="capitalize">
              {task.priority}
            </Badge>
            {(task.progressPercent ?? 0) > 0 ? (
              <Badge variant="secondary">{task.progressPercent}%</Badge>
            ) : null}
            {(task.commentCount ?? 0) > 0 ? (
              <Badge variant="outline">{task.commentCount} comments</Badge>
            ) : null}
          </div>
          {task.createdByName ? (
            <p className="mt-1 text-xs text-muted-foreground">Created by {task.createdByName}</p>
          ) : null}
          {task.assigneeNames?.length ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Assigned: {task.assigneeNames.join(", ")}
            </p>
          ) : null}
          {task.dueDate ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Due {format(new Date(task.dueDate), "MMM d, yyyy")}
            </p>
          ) : null}
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={onEdit}>
            Edit
          </Button>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={onDelete}>
            Delete
          </Button>
        </div>
      </div>

      {editing ? (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <div>
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["todo", "in_progress", "blocked", "review", "done"].map((s) => (
                    <SelectItem key={s} value={s}>
                      {s.replace(/_/g, " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["low", "medium", "high", "urgent"].map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Internal notes</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={saving}
              onClick={() =>
                onSave({
                  title,
                  status,
                  priority,
                  internalNotes: notes,
                  assigneeIds: task.assigneeIds,
                })
              }
            >
              Save
            </Button>
            <Button size="sm" variant="ghost" onClick={onCancelEdit}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {expanded ? (
        <div className="mt-4 border-t border-border pt-4 space-y-4">
          {(task.activityHistory?.length ?? 0) > 0 ? (
            <div>
              <p className="mb-2 text-sm font-medium">Activity</p>
              <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-muted-foreground">
                {task.activityHistory!.map((a) => (
                  <li key={a.id}>
                    {a.title}
                    {a.actorName ? ` · ${a.actorName}` : ""}
                    {a.createdAt ? ` · ${format(new Date(a.createdAt), "MMM d")}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="mb-2 text-sm font-medium">Comments</p>
          <PmTaskCommentSection
            workspaceId={workspaceId}
            projectId={projectId}
            taskId={task.id}
            comments={comments}
            onPosted={onRefresh}
          />
        </div>
      ) : null}
    </div>
  );
}
