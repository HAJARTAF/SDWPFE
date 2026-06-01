export type {
  StudentEducationHub,
  StudentEducationAssignment,
  StudentEducationExam,
  StudentEducationGrade,
  StudentGradeSummary,
  StudentEducationEvent,
  StudentEducationAttendanceRecord,
  StudentEducationDocument,
  StudentEducationNotification,
  StudentTimetableSlot,
  StudentEducationAnnouncement,
  StudentEducationProfessor,
} from "@/lib/api";

export type CalendarViewMode = "month" | "week" | "day";

export type AssignmentStatus = "pending" | "submitted" | "late" | "graded";
