import type { DesignAgencyHub } from "@/lib/api";

export const EMPTY_DESIGN_HUB: DesignAgencyHub = {
  persona: "project_manager",
  stats: {
    activeProjects: 0,
    pendingTasks: 0,
    completedTasks: 0,
    pendingApprovals: 0,
    scheduledPosts: 0,
    campaignCount: 0,
    teamSize: 0,
    revenue: 0,
  },
  projects: [],
  tasks: [],
  campaigns: [],
  posts: [],
  socialTasks: [],
  assets: [],
  revisions: [],
  events: [],
  members: [],
  chartData: [],
  activities: [],
};
