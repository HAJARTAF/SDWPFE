export const TASK_STATUSES = ["backlog", "todo", "in_progress", "testing", "done"] as const;
export const TASK_PRIORITIES = ["low", "medium", "high", "critical"] as const;
export const TASK_TYPES = ["feature", "bugfix", "chore", "spike", "qa", "devops"] as const;
export const SPRINT_STATUSES = ["planned", "active", "completed", "cancelled"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export function statusLabel(status: string) {
  return status.replace(/_/g, " ");
}

export function sprintStatusLabel(status?: string) {
  if (!status) return "—";
  return status.replace(/_/g, " ");
}

export function priorityTone(priority?: string) {
  switch (priority) {
    case "critical":
      return "bg-destructive/15 text-destructive";
    case "high":
      return "bg-orange-500/15 text-orange-700 dark:text-orange-400";
    case "low":
      return "bg-muted text-muted-foreground";
    default:
      return "bg-blue-500/10 text-blue-700 dark:text-blue-400";
  }
}

/** Three-column board used on My tasks / project task Kanban. */
export const TASK_KANBAN_COLUMNS = [
  {
    id: "todo",
    label: "To do",
    statuses: ["backlog", "todo"] as TaskStatus[],
    dropStatus: "todo" as TaskStatus,
  },
  {
    id: "in_progress",
    label: "In progress",
    statuses: ["in_progress", "testing"] as TaskStatus[],
    dropStatus: "in_progress" as TaskStatus,
  },
  {
    id: "done",
    label: "Finished",
    statuses: ["done"] as TaskStatus[],
    dropStatus: "done" as TaskStatus,
  },
] as const;

export type TaskKanbanColumnId = (typeof TASK_KANBAN_COLUMNS)[number]["id"];

export function kanbanColumnForStatus(status: string): TaskKanbanColumnId {
  const col = TASK_KANBAN_COLUMNS.find((c) =>
    (c.statuses as readonly string[]).includes(status),
  );
  return col?.id ?? "todo";
}
