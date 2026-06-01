import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { EMPTY_CUSTOM_BOARD } from "./emptyHub";

const BOARD_KEY = "custom-board";

export function useCustomBoard(workspaceId?: string, projectId?: string, isOffline = false) {
  const query = useQuery({
    queryKey: [BOARD_KEY, workspaceId, projectId],
    queryFn: () => api.customProductivity.getBoard(workspaceId!, projectId!),
    enabled: Boolean(workspaceId && projectId && !isOffline),
    staleTime: 15_000,
    retry: false,
  });

  const board =
    !projectId || isOffline || query.isError || !query.data ? EMPTY_CUSTOM_BOARD : query.data;

  const moveTask = useCallback(
    async (taskId: string, body: { listId?: string; order?: number; status?: string }) => {
      if (isOffline || !workspaceId) return;
      await api.customProductivity.moveTask(workspaceId, taskId, body);
      await query.refetch();
    },
    [isOffline, workspaceId, query],
  );

  return {
    board,
    isLoading: Boolean(workspaceId && projectId && !isOffline && query.isLoading),
    moveTask,
    refetch: query.refetch,
  };
}
