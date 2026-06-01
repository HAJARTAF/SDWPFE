import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export function useDesignWorkflow(
  workspaceId: string | undefined,
  calendarParams?: Record<string, string>,
) {
  const queryClient = useQueryClient();
  const params = calendarParams ?? { mode: "weekly" };

  const calendarQuery = useQuery({
    queryKey: ["design-workflow-calendar", workspaceId, params],
    queryFn: () => api.designWorkflow.getCalendar(workspaceId!, params),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  const reportsQuery = useQuery({
    queryKey: ["design-daily-reports", workspaceId, calendarParams?.userId],
    queryFn: () =>
      api.designWorkflow.listDailyReports(workspaceId!, {
        mine: calendarParams?.scope === "team" ? "false" : "true",
        ...(calendarParams?.userId ? { userId: calendarParams.userId } : {}),
      }),
    enabled: Boolean(workspaceId),
    retry: false,
  });

  const analyticsQuery = useQuery({
    queryKey: ["design-workflow-analytics", workspaceId],
    queryFn: () => api.designWorkflow.getAnalytics(workspaceId!),
    enabled: Boolean(workspaceId) && calendarParams?.scope === "team",
    retry: false,
  });

  async function invalidateAll() {
    if (!workspaceId) return;
    await queryClient.invalidateQueries({ queryKey: ["design-workflow-calendar", workspaceId] });
    await queryClient.invalidateQueries({ queryKey: ["design-daily-reports", workspaceId] });
    await queryClient.invalidateQueries({ queryKey: ["design-workflow-analytics", workspaceId] });
    await queryClient.invalidateQueries({ queryKey: ["pm-workflow", workspaceId] });
  }

  return {
    calendar: calendarQuery.data,
    reports: reportsQuery.data?.reports ?? [],
    analytics: analyticsQuery.data,
    isLoading: calendarQuery.isLoading,
    isReportsLoading: reportsQuery.isLoading,
    isOffline: calendarQuery.isError,
    refresh: async () => {
      await Promise.all([
        calendarQuery.refetch(),
        reportsQuery.refetch(),
        analyticsQuery.refetch(),
      ]);
    },
    invalidateAll,
  };
}
