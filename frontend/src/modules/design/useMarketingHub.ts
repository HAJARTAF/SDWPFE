import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiClientError, type MarketingHub } from "@/lib/api";
import { MARKETING_CAMPAIGN_TYPE_LABELS, MARKETING_DEPARTMENT_KEYS } from "./marketing/constants";

const MK_HUB_KEY = "marketing-hub";

function isNetworkError(error: unknown): boolean {
  return error instanceof ApiClientError && error.status === 0;
}

const EMPTY_HUB: MarketingHub = {
  role: "student",
  meta: { dataSource: "none", description: "No data yet" },
  stats: {
    activeCampaigns: 0,
    totalCampaigns: 0,
    totalBudget: 0,
    totalAllocated: 0,
    totalSpent: 0,
    totalRemaining: 0,
    budgetUsedPct: 0,
    pendingApprovals: 0,
    upcomingLaunches: 0,
    unreadNotifications: 0,
    openBudgetRequests: 0,
    avgRoi: 0,
    reportsCount: 0,
  },
  campaigns: [],
  departmentBudgets: [],
  strategies: [],
  reports: [],
  approvals: [],
  resources: [],
  events: [],
  creativeRequests: [],
  assets: [],
  revisions: [],
  posts: [],
  budget: {
    summary: {
      totalAllocated: 0,
      totalSpent: 0,
      totalRemaining: 0,
      pendingExpenses: 0,
      approvedSpending: 0,
      openRequests: 0,
    },
    campaigns: [],
    platformAllocations: [],
    promotions: [],
    spendingRecords: [],
    budgetRequests: [],
    spendingByPlatform: [],
    platformKeys: [],
  },
  team: [],
  notifications: [],
  widgets: {
    launches: [],
    upcomingDeadlines: [],
    pendingApprovals: [],
    teamActivity: [],
    budgetSummary: {
      totalAllocated: 0,
      totalSpent: 0,
      totalRemaining: 0,
      pendingExpenses: 0,
      approvedSpending: 0,
      openRequests: 0,
    },
  },
  chartData: [],
  departmentKeys: [...MARKETING_DEPARTMENT_KEYS],
  campaignTypeLabels: MARKETING_CAMPAIGN_TYPE_LABELS,
};

export function useMarketingHub(workspaceId?: string) {
  const queryClient = useQueryClient();
  const enabled = Boolean(workspaceId);

  const query = useQuery({
    queryKey: [MK_HUB_KEY, workspaceId],
    queryFn: () => api.marketingManager.getHub(workspaceId!),
    enabled,
    staleTime: 15_000,
    retry: (failureCount, error) => {
      if (isNetworkError(error)) return failureCount < 3;
      return false;
    },
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    refetchOnWindowFocus: true,
  });

  const isOffline = Boolean(enabled && query.isError);
  const apiError = query.isError ? query.error : null;

  const hub: MarketingHub = useMemo(() => {
    if (query.data) return query.data;
    return EMPTY_HUB;
  }, [query.data]);

  const refresh = useCallback(() => {
    return queryClient.invalidateQueries({ queryKey: [MK_HUB_KEY, workspaceId] });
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
