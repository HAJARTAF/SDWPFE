import type { DesignClientHub } from "@/lib/api";

export const EMPTY_CLIENT_HUB: DesignClientHub = {
  projects: [],
  stats: {
    projectCount: 0,
    pendingReview: 0,
    approvedCount: 0,
    deliverableCount: 0,
    unreadNotifications: 0,
  },
  approvals: [],
  deliverables: [],
  downloads: [],
  events: [],
  calendarItems: [],
  timeline: [],
  notifications: [],
  projectManagers: [],
};
