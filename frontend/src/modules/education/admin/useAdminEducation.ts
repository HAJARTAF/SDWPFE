import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiClientError } from "@/lib/api";
import { EMPTY_ADMIN_HUB } from "./emptyHub";
import type { AdminEducationHub } from "@/lib/api";
import { EDUCATION_LIVE_QUERY, invalidateEducationHubs } from "../educationSync";

const QUERY_KEY = "admin-education-hub";

export function useAdminEducation(workspaceId?: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const query = useQuery({
    queryKey: [QUERY_KEY, workspaceId],
    queryFn: () => api.adminEducation.getHub(workspaceId!),
    enabled,
    ...EDUCATION_LIVE_QUERY,
    retry: 1,
  });

  const hub: AdminEducationHub = useMemo(() => {
    if (!enabled || query.isError || !query.data) return EMPTY_ADMIN_HUB;
    return query.data;
  }, [enabled, query.isError, query.data]);

  const isOffline = enabled && query.isError;
  const isEmpty =
    enabled &&
    !query.isLoading &&
    !query.isError &&
    hub.stats.totalStudents === 0 &&
    hub.stats.totalGroups === 0;

  const isLoading = enabled && query.isLoading;

  const refresh = useCallback(() => {
    return invalidateEducationHubs(queryClient, workspaceId);
  }, [queryClient, workspaceId]);

  const createGrade = useCallback(
    async (body: { name: string; description?: string }) => {
      if (!workspaceId || isOffline) throw new ApiClientError("Sign in to save.", 400);
      await api.adminEducation.createGrade(workspaceId, body);
      await refresh();
    },
    [workspaceId, isOffline, refresh],
  );

  const createGroup = useCallback(
    async (body: { name: string; description?: string; gradeId?: string }) => {
      if (!workspaceId || isOffline) throw new ApiClientError("Sign in to save.", 400);
      await api.adminEducation.createGroup(workspaceId, body);
      await refresh();
    },
    [workspaceId, isOffline, refresh],
  );

  const deleteGroup = useCallback(
    async (groupId: string) => {
      if (!workspaceId || isOffline) throw new ApiClientError("Sign in to save.", 400);
      await api.adminEducation.deleteGroup(workspaceId, groupId);
      await refresh();
    },
    [workspaceId, isOffline, refresh],
  );

  return {
    hub,
    isOffline,
    isEmpty,
    isLoading,
    error: query.error,
    refresh,
    createGrade,
    createGroup,
    deleteGroup,
  };
}
