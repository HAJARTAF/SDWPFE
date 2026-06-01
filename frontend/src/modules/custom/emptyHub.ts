import type { CustomBoard, CustomProductivityHub } from "@/lib/api";

export const EMPTY_CUSTOM_HUB: CustomProductivityHub = {
  stats: {
    projectsCount: 0,
    tasksTotal: 0,
    tasksCompleted: 0,
    tasksOverdue: 0,
    tasksDueSoon: 0,
    unreadNotifications: 0,
    membersCount: 0,
    completionRate: 0,
  },
  projects: [],
  upcomingEvents: [],
  recentTasks: [],
  notifications: [],
  documents: [],
  widgets: [],
  members: [],
  activities: [],
  chartData: [],
};

export const EMPTY_CUSTOM_BOARD: CustomBoard = {
  project: { id: "", name: "", description: "", color: "" },
  lists: [],
  tasksByList: {},
};
