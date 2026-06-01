import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type SocialMediaHub } from "@/lib/api";
import { EMPTY_SOCIAL_HUB } from "./social/emptyHub";

const SM_HUB_KEY = "social-media-hub";

export function useSocialMediaHub(workspaceId?: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const query = useQuery({
    queryKey: [SM_HUB_KEY, workspaceId],
    queryFn: () => api.socialManager.getHub(workspaceId!),
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const isOffline = Boolean(enabled && query.isError);
  const apiError = query.isError ? query.error : null;

  const hub: SocialMediaHub = useMemo(() => {
    if (query.data) return query.data;
    return EMPTY_SOCIAL_HUB;
  }, [query.data]);

  const refresh = useCallback(() => {
    return queryClient.invalidateQueries({ queryKey: [SM_HUB_KEY, workspaceId] });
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
