import { isBefore, startOfDay } from "date-fns";
import type { DesignSocialTask } from "@/lib/api";

export type SocialTaskFilter = "all" | "upcoming" | "in_progress" | "done" | "late";

export function isTaskLate(task: DesignSocialTask, now = new Date()): boolean {
  if (task.status === "done" || !task.dueDate) return false;
  return isBefore(startOfDay(new Date(task.dueDate)), startOfDay(now));
}

export function isTaskUpcoming(task: DesignSocialTask, now = new Date()): boolean {
  if (task.status === "done" || isTaskLate(task, now)) return false;
  if (task.status === "in_progress") return false;
  return task.status === "todo";
}

export function classifyTask(
  task: DesignSocialTask,
  now = new Date(),
): Exclude<SocialTaskFilter, "all"> {
  if (task.status === "done") return "done";
  if (isTaskLate(task, now)) return "late";
  if (task.status === "in_progress") return "in_progress";
  return "upcoming";
}

export function filterSocialTasks(
  tasks: DesignSocialTask[],
  filter: SocialTaskFilter,
  now = new Date(),
) {
  if (filter === "all") return tasks;
  return tasks.filter((t) => classifyTask(t, now) === filter);
}

export function countSocialTasksByBucket(tasks: DesignSocialTask[], now = new Date()) {
  const counts = { upcoming: 0, in_progress: 0, done: 0, late: 0 };
  for (const t of tasks) {
    counts[classifyTask(t, now)] += 1;
  }
  return counts;
}
