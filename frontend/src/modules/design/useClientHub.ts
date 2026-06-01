import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type DesignClientHub } from "@/lib/api";
import { EMPTY_CLIENT_HUB } from "./client/emptyHub";

const CLIENT_HUB_KEY = "design-client-hub";

export function useClientHub(workspaceId?: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const query = useQuery({
    queryKey: [CLIENT_HUB_KEY, workspaceId],
    queryFn: () => api.designClient.getHub(workspaceId!),
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const isOffline = Boolean(enabled && query.isError);

  const hub: DesignClientHub = useMemo(() => {
    if (query.data?.hub) return query.data.hub;
    return EMPTY_CLIENT_HUB;
  }, [query.data]);

  const refresh = useCallback(() => {
    return queryClient.invalidateQueries({ queryKey: [CLIENT_HUB_KEY, workspaceId] });
  }, [queryClient, workspaceId]);

  return {
    hub,
    isOffline,
    isLoading: enabled && query.isLoading,
    isConnected: Boolean(query.data?.hub),
    refresh,
  };
}
