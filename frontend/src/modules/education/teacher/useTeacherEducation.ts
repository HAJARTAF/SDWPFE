import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiClientError } from "@/lib/api";
import { EMPTY_TEACHER_HUB } from "./emptyHub";
import type { TeacherEducationHub } from "./types";
import { EDUCATION_LIVE_QUERY, invalidateEducationHubs } from "../educationSync";

const QUERY_KEY = "teacher-education-hub";

export function useTeacherEducation(workspaceId?: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const query = useQuery({
    queryKey: [QUERY_KEY, workspaceId],
    queryFn: () => api.teacherEducation.getHub(workspaceId!),
    enabled,
    ...EDUCATION_LIVE_QUERY,
    retry: 1,
  });

  const hub: TeacherEducationHub = useMemo(() => {
    if (!enabled || query.isError || !query.data) return EMPTY_TEACHER_HUB;
    return query.data;
  }, [enabled, query.isError, query.data]);

  const isOffline = enabled && query.isError;
  const isEmpty = enabled && !query.isLoading && !query.isError && hub.meta?.dataSource === "empty";

  const isLoading = enabled && query.isLoading;

  const refresh = useCallback(() => {
    return invalidateEducationHubs(queryClient, workspaceId);
  }, [queryClient, workspaceId]);

  const upsertExamGrades = useCallback(
    async (
      examId: string,
      entries: Array<{ studentId: string; grade: number; comment?: string }>,
      publishToStudents = true,
    ) => {
      if (!workspaceId || isOffline) {
        throw new ApiClientError("Sign in to a workspace to save grades.", 400);
      }
      await api.teacherEducation.upsertExamGrades(workspaceId, examId, {
        entries,
        publishToStudents,
      });
      await refresh();
    },
    [workspaceId, isOffline, refresh],
  );

  const createAnnouncement = useCallback(
    async (body: {
      title: string;
      content: string;
      pinned?: boolean;
      audience?: string;
      audienceTargets?: Array<{ type: string; workspaceId?: string | null }>;
    }) => {
      if (!workspaceId || isOffline) {
        throw new ApiClientError("Sign in to a workspace to post announcements.", 400);
      }
      await api.teacherEducation.createAnnouncement(workspaceId, body);
      await refresh();
    },
    [workspaceId, isOffline, refresh],
  );

  const teachingCourses = hub.teachingCourses?.length ? hub.teachingCourses : [];
  const canManageAllCourses = hub.canManageAllCourses ?? false;

  return {
    hub,
    teachingCourses,
    canManageAllCourses,
    isOffline,
    isEmpty,
    isLoading,
    error: query.error,
    refresh,
    upsertExamGrades,
    createAnnouncement,
  };
}
