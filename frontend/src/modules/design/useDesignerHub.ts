import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type GraphicDesignerHub } from "@/lib/api";
import { EMPTY_DESIGNER_HUB } from "./designer/emptyHub";

const DESIGNER_HUB_KEY = "graphic-designer-hub";

export function useDesignerHub(workspaceId?: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const query = useQuery({
    queryKey: [DESIGNER_HUB_KEY, workspaceId],
    queryFn: () => api.graphicDesigner.getHub(workspaceId!),
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const isOffline = Boolean(enabled && query.isError);
  const apiError = query.isError ? query.error : null;

  const hub: GraphicDesignerHub = useMemo(() => {
    if (query.data) return query.data;
    return EMPTY_DESIGNER_HUB;
  }, [query.data]);

  const refresh = useCallback(() => {
    return queryClient.invalidateQueries({ queryKey: [DESIGNER_HUB_KEY, workspaceId] });
  }, [queryClient, workspaceId]);

  return {
    hub,
    isOffline,
    apiError,
    isLoading: enabled && query.isLoading,
    isConnected: Boolean(query.data),
    refresh,
  };
}
