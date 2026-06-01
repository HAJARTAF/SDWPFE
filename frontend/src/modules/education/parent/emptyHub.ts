import type { ParentEducationHub } from "./types";

const EMPTY_GRADE_SUMMARY = {
  weightedAverage: null as number | null,
  semesterAverage: null as number | null,
  yearlyAverage: null as number | null,
  gpa: null as number | null,
  bySubject: [] as Array<{ subject: string; average: number; count: number }>,
};

export const EMPTY_PARENT_HUB: ParentEducationHub = {
  children: [],
  selectedStudentId: "",
  child: { id: "", name: "", email: "", relationship: "" },
  stats: {
    attendanceRate: null,
    absences: 0,
    late: 0,
    pendingAssignments: 0,
    upcomingExams: 0,
    weightedAverage: null,
    gpa: null,
    unreadNotifications: 0,
    unreadMessages: 0,
  },
  assignments: [],
  exams: [],
  grades: [],
  gradeSummary: EMPTY_GRADE_SUMMARY,
  attendance: { records: [], summary: { rate: 0, absences: 0, late: 0, excused: 0 } },
  events: [],
  announcements: [],
  notifications: [],
  teachers: [],
  upcomingExams: [],
  recentGrades: [],
  recentAssignments: [],
  recentAnnouncements: [],
};
