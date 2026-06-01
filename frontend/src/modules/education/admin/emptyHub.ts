import type { AdminEducationHub } from "@/lib/api";

export const EMPTY_ADMIN_HUB: AdminEducationHub = {
  workspace: { id: "", name: "Department", type: "department" },
  stats: {
    totalStudents: 0,
    totalTeachers: 0,
    totalGroups: 0,
    attendanceRate: null,
    upcomingExams: 0,
    pendingSubmissions: 0,
    pendingRequests: 0,
    pendingGradeValidations: 0,
    averagePerformance: null,
    recentAnnouncements: [],
    upcomingEvents: [],
  },
  hierarchy: { root: { id: "", name: "", type: "department" }, grades: [], unassignedGroups: [] },
  activities: [],
};
