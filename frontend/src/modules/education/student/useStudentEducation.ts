import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiClientError } from "@/lib/api";
import { EMPTY_STUDENT_HUB } from "./emptyHub";
import type { StudentEducationHub } from "./types";
import { EDUCATION_LIVE_QUERY, invalidateEducationHubs } from "../educationSync";

const QUERY_KEY = "student-education-hub";

export function useStudentEducation(workspaceId?: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const query = useQuery({
    queryKey: [QUERY_KEY, workspaceId],
    queryFn: () => api.studentEducation.getHub(workspaceId!),
    enabled,
    ...EDUCATION_LIVE_QUERY,
    retry: 1,
  });

  const hub: StudentEducationHub = useMemo(() => {
    if (!enabled) return EMPTY_STUDENT_HUB;
    if (query.isError || !query.data) return EMPTY_STUDENT_HUB;
    return query.data;
  }, [enabled, query.isError, query.data]);

  const isOffline = enabled && query.isError;
  const isEmpty =
    enabled &&
    !query.isLoading &&
    !query.isError &&
    hub.meta?.dataSource === "empty" &&
    hub.assignments.length === 0 &&
    hub.exams.length === 0;

  const isLoading = enabled && query.isLoading;

  const refresh = useCallback(() => {
    return invalidateEducationHubs(queryClient, workspaceId);
  }, [queryClient, workspaceId]);

  const submitAssignment = useCallback(
    async (
      assignmentId: string,
      payload: {
        files: Array<{ name: string; mimeType?: string; dataUrl: string }>;
        note?: string;
      },
    ) => {
      if (!workspaceId || isOffline) {
        throw new ApiClientError("Sign in to a workspace to submit assignments.", 400);
      }
      await api.studentEducation.submitAssignment(workspaceId, assignmentId, payload);
      await refresh();
    },
    [workspaceId, isOffline, refresh],
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!workspaceId || isOffline) return;
      await api.studentEducation.markNotificationRead(workspaceId, notificationId);
      await refresh();
    },
    [workspaceId, isOffline, refresh],
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!workspaceId || isOffline) return;
    await api.studentEducation.markAllNotificationsRead(workspaceId);
    await refresh();
  }, [workspaceId, isOffline, refresh]);

  return {
    hub,
    isOffline,
    isEmpty,
    isLoading,
    error: query.error,
    refresh,
    submitAssignment,
    markNotificationRead,
    markAllNotificationsRead,
  };
}
