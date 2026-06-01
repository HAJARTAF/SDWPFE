import type { GraphicDesignerHub } from "@/lib/api";

export const EMPTY_DESIGNER_HUB: GraphicDesignerHub = {
  role: "designer",
  meta: { dataSource: "none", description: "No data yet" },
  stats: {
    assignedTasks: 0,
    urgentDeadlines: 0,
    pendingRevisions: 0,
    pendingApprovals: 0,
    recentUploads: 0,
    unreadNotifications: 0,
    activeProjects: 0,
  },
  widgets: {
    assignedTasks: [],
    upcomingDeadlines: [],
    revisionRequests: [],
    pendingApprovals: [],
    recentUploads: [],
    teamActivity: [],
    notifications: [],
  },
  tasks: [],
  uploads: [],
  assets: [],
  revisions: [],
  approvals: [],
  projects: [],
  events: [],
  notifications: [],
};
