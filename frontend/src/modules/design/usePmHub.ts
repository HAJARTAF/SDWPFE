import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type DesignPmHub } from "@/lib/api";
import { EMPTY_PM_HUB } from "./emptyPmHub";

const PM_HUB_KEY = "design-pm-hub";

export function usePmHub(workspaceId?: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const hubQuery = useQuery({
    queryKey: [PM_HUB_KEY, workspaceId],
    queryFn: () => api.designPm.getHub(workspaceId!),
    enabled,
    staleTime: 15_000,
    retry: false,
  });

  const hub: DesignPmHub = useMemo(() => {
    if (!enabled || hubQuery.isError || !hubQuery.data) return EMPTY_PM_HUB;
    return hubQuery.data;
  }, [enabled, hubQuery.isError, hubQuery.data]);

  const refresh = useCallback(() => {
    return queryClient.invalidateQueries({ queryKey: [PM_HUB_KEY, workspaceId] });
  }, [queryClient, workspaceId]);

  return {
    hub,
    isOffline: !enabled || hubQuery.isError,
    isEmpty: enabled && !hubQuery.isLoading && !hubQuery.isError && hub.projects.length === 0,
    isLoading: enabled && hubQuery.isLoading,
    refresh,
  };
}
