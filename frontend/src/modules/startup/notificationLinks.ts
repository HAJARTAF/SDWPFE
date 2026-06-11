import type { StartupNotification } from "@/lib/api";

/** Deep-link sprint/task notifications to the Tasks Kanban view. */
export function startupNotificationSearch(
  notification: StartupNotification,
  workspaceId: string,
): Record<string, string> | null {
  if (notification.linkKind !== "sprint" && notification.linkKind !== "task") return null;
  if (notification.linkKind === "task" && !notification.linkId) return null;

  const search: Record<string, string> = {
    view: "tasks",
    ws: workspaceId,
  };
  if (notification.linkProjectId) search.projectId = notification.linkProjectId;
  return search;
}

/** @deprecated Use startupNotificationSearch */
export const sprintNotificationSearch = startupNotificationSearch;
