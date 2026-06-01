import type { SocialMediaHub } from "@/lib/api";

export const EMPTY_SOCIAL_HUB: SocialMediaHub = {
  stats: {
    todayScheduled: 0,
    upcomingWeek: 0,
    delayed: 0,
    pendingApprovals: 0,
    activeCampaigns: 0,
    openCreativeRequests: 0,
    unreadNotifications: 0,
    adBudgetTotal: 0,
    adSpent: 0,
    totalEngagement: 0,
  },
  posts: [],
  campaigns: [],
  creativeRequests: [],
  assets: [],
  notifications: [],
  designers: [],
  events: [],
  analytics: {
    engagementSeries: [],
    platformBreakdown: [],
    campaignPerformance: [],
    postingFrequency: 0,
  },
  widgets: {
    todayPosts: [],
    upcomingCampaigns: [],
    pendingDesignRequests: [],
    approvalQueue: [],
    recentActivity: [],
  },
};
