import type { CustomBoard, CustomProductivityHub } from "@/lib/api";

export const DEMO_CUSTOM_BOARD: CustomBoard = {
  project: {
    id: "p1",
    name: "Getting Started",
    description: "Demo project",
    color: "oklch(0.55 0.12 280)",
  },
  lists: [
    { id: "l1", name: "To Do", statusGroup: "todo", order: 0 },
    { id: "l2", name: "In Progress", statusGroup: "in_progress", order: 1 },
    { id: "l3", name: "Review", statusGroup: "review", order: 2 },
    { id: "l4", name: "Done", statusGroup: "done", order: 3 },
  ],
  tasksByList: {
    l1: [
      {
        id: "t1",
        projectId: "p1",
        listId: "l1",
        title: "Invite your team",
        status: "todo",
        priority: "high",
        labels: ["Onboarding"],
      },
      {
        id: "t2",
        projectId: "p1",
        listId: "l1",
        title: "Set up integrations",
        status: "todo",
        priority: "medium",
      },
    ],
    l2: [
      {
        id: "t3",
        projectId: "p1",
        listId: "l2",
        title: "Customize your board",
        status: "in_progress",
        priority: "medium",
        labels: ["Setup"],
      },
    ],
    l3: [],
    l4: [
      {
        id: "t4",
        projectId: "p1",
        listId: "l4",
        title: "Explore overview dashboard",
        status: "done",
        priority: "low",
      },
    ],
  },
};

export const DEMO_CUSTOM_HUB: CustomProductivityHub = {
  stats: {
    projectsCount: 3,
    tasksTotal: 24,
    tasksCompleted: 11,
    tasksOverdue: 2,
    tasksDueSoon: 5,
    unreadNotifications: 4,
    membersCount: 8,
    completionRate: 46,
  },
  projects: [
    {
      id: "p1",
      name: "Marketing Team",
      description: "Campaigns & brand",
      color: "oklch(0.55 0.12 280)",
    },
    { id: "p2", name: "Product Launch", description: "Q3 release", color: "oklch(0.62 0.16 255)" },
  ],
  upcomingEvents: [
    {
      id: "e1",
      title: "Sprint planning",
      startAt: new Date(Date.now() + 86400000).toISOString(),
      endAt: new Date(Date.now() + 90000000).toISOString(),
      eventType: "meeting",
    },
  ],
  recentTasks: [],
  notifications: [],
  documents: [],
  widgets: [],
  members: [],
  activities: [],
  chartData: [
    { label: "Mon", value: 4 },
    { label: "Tue", value: 6 },
    { label: "Wed", value: 5 },
    { label: "Thu", value: 8 },
    { label: "Fri", value: 7 },
  ],
};
