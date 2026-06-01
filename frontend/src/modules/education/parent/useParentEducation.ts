import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { EMPTY_PARENT_HUB } from "./emptyHub";
import type { ParentEducationHub } from "./types";

const QUERY_KEY = "parent-education-hub";
const STORAGE_KEY = "sdw-parent-selected-student";

export function useParentEducation(workspaceId?: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const [selectedStudentId, setSelectedStudentId] = useState<string | undefined>(() => {
    if (typeof window === "undefined" || !workspaceId) return undefined;
    return sessionStorage.getItem(`${STORAGE_KEY}:${workspaceId}`) ?? undefined;
  });

  useEffect(() => {
    if (!workspaceId || !selectedStudentId) return;
    sessionStorage.setItem(`${STORAGE_KEY}:${workspaceId}`, selectedStudentId);
  }, [workspaceId, selectedStudentId]);

  const query = useQuery({
    queryKey: [QUERY_KEY, workspaceId, selectedStudentId],
    queryFn: () => api.parentEducation.getHub(workspaceId!, selectedStudentId),
    enabled,
    staleTime: 60_000,
    retry: false,
  });

  useEffect(() => {
    if (query.data?.selectedStudentId && query.data.selectedStudentId !== selectedStudentId) {
      setSelectedStudentId(query.data.selectedStudentId);
    }
  }, [query.data?.selectedStudentId, selectedStudentId]);

  const hub: ParentEducationHub = useMemo(() => {
    if (!enabled || query.isError || !query.data) return EMPTY_PARENT_HUB;
    return query.data;
  }, [enabled, query.isError, query.data]);

  const isOffline = !enabled || query.isError;
  const isEmpty = enabled && !query.isLoading && !query.isError && hub.children.length === 0;
  const isLoading = enabled && query.isLoading;

  const selectChild = useCallback((studentId: string) => {
    setSelectedStudentId(studentId);
  }, []);

  const refresh = useCallback(() => {
    if (workspaceId) {
      return queryClient.invalidateQueries({ queryKey: [QUERY_KEY, workspaceId] });
    }
    return Promise.resolve();
  }, [queryClient, workspaceId]);

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!workspaceId || isOffline) return;
      await api.parentEducation.markNotificationRead(workspaceId, notificationId);
      await refresh();
    },
    [workspaceId, isOffline, refresh],
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!workspaceId || isOffline) return;
    await api.parentEducation.markAllNotificationsRead(workspaceId, selectedStudentId);
    await refresh();
  }, [workspaceId, isOffline, selectedStudentId, refresh]);

  return {
    hub,
    isOffline,
    isEmpty,
    isLoading,
    error: query.error,
    selectedStudentId: hub.selectedStudentId,
    selectChild,
    refresh,
    markNotificationRead,
    markAllNotificationsRead,
  };
}
