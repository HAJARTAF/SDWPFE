import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  getTeacherHub,
  getTeacherTimetableHandler,
  getTeacherCalendar,
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
  listTeacherAssignments,
  createTeacherAssignment,
  listAssignmentSubmissions,
  gradeSubmission,
  listTeacherExams,
  createTeacherExam,
  upsertExamGrades,
  deleteTeacherExam,
  listTeacherStudents,
  getTeacherAttendance,
  upsertAttendance,
  listAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  archiveAnnouncement,
  deleteAnnouncement,
  listTeacherDocuments,
  uploadTeacherDocument,
  getAttendanceRoster,
  bulkAttendance,
  listParentLinks,
  listStudentParents,
  ensureParentMessageThread,
  createParentNote,
  ensureTeacherStudentThread,
} from "../controllers/teacherEducationController.js";
import { listMyRequests, createMyRequest } from "../controllers/educationRequestsController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getTeacherHub));
router.get("/timetable", asyncHandler(getTeacherTimetableHandler));
router.get("/calendar", asyncHandler(getTeacherCalendar));
router.post("/calendar", asyncHandler(createCalendarEvent));
router.patch("/calendar/:eventId", asyncHandler(updateCalendarEvent));
router.delete("/calendar/:eventId", asyncHandler(deleteCalendarEvent));
router.get("/assignments", asyncHandler(listTeacherAssignments));
router.post("/assignments", asyncHandler(createTeacherAssignment));
router.get("/assignments/:id/submissions", asyncHandler(listAssignmentSubmissions));
router.patch("/assignments/submissions/:assignmentId/grade", asyncHandler(gradeSubmission));
router.get("/exams", asyncHandler(listTeacherExams));
router.post("/exams", asyncHandler(createTeacherExam));
router.patch("/exams/:examId/grades", asyncHandler(upsertExamGrades));
router.delete("/exams/:examId", asyncHandler(deleteTeacherExam));
router.get("/students", asyncHandler(listTeacherStudents));
router.get("/attendance", asyncHandler(getTeacherAttendance));
router.post("/attendance", asyncHandler(upsertAttendance));
router.get("/announcements", asyncHandler(listAnnouncements));
router.post("/announcements", asyncHandler(createAnnouncement));
router.patch("/announcements/:announcementId", asyncHandler(updateAnnouncement));
router.patch("/announcements/:announcementId/archive", asyncHandler(archiveAnnouncement));
router.delete("/announcements/:announcementId", asyncHandler(deleteAnnouncement));
router.get("/documents", asyncHandler(listTeacherDocuments));
router.post("/documents", asyncHandler(uploadTeacherDocument));
router.get("/attendance/roster", asyncHandler(getAttendanceRoster));
router.post("/attendance/bulk", asyncHandler(bulkAttendance));
router.get("/parent-links", asyncHandler(listParentLinks));
router.get("/students/:studentId/parents", asyncHandler(listStudentParents));
router.post("/messages/parent-thread", asyncHandler(ensureParentMessageThread));
router.post("/messages/student-thread", asyncHandler(ensureTeacherStudentThread));
router.post("/messages/parent-note", asyncHandler(createParentNote));
router.get("/requests", asyncHandler(listMyRequests));
router.post("/requests", asyncHandler(createMyRequest));

export default router;
