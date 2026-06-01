import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { EMPTY_CUSTOM_HUB } from "./emptyHub";
import type { CustomProductivityHub } from "@/lib/api";

const HUB_KEY = "custom-productivity-hub";

export function useCustomProductivity(workspaceId?: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const hubQuery = useQuery({
    queryKey: [HUB_KEY, workspaceId],
    queryFn: () => api.customProductivity.getHub(workspaceId!),
    enabled,
    staleTime: 20_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const hub: CustomProductivityHub = useMemo(() => {
    if (!enabled || hubQuery.isError || !hubQuery.data) return EMPTY_CUSTOM_HUB;
    return hubQuery.data;
  }, [enabled, hubQuery.isError, hubQuery.data]);

  const isOffline = !enabled || hubQuery.isError;
  const isEmpty =
    enabled &&
    !hubQuery.isLoading &&
    !hubQuery.isError &&
    hub.projects.length === 0 &&
    hub.stats.tasksTotal === 0;

  const refresh = useCallback(() => {
    return queryClient.invalidateQueries({ queryKey: [HUB_KEY, workspaceId] });
  }, [queryClient, workspaceId]);

  return {
    hub,
    isOffline,
    isEmpty,
    isLoading: enabled && hubQuery.isLoading,
    refresh,
  };
}
