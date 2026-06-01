import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  getStudentHub,
  getStudentTimetableHandler,
  getStudentDashboard,
  getStudentCalendar,
  listStudentAssignments,
  getStudentAssignment,
  submitAssignment,
  getStudentGrades,
  listStudentExams,
  getStudentAttendance,
  listStudentDocuments,
  listStudentNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getStudentFamilyHub,
  ensureStudentParentThread,
  ensureStudentTeacherThread,
} from "../controllers/studentEducationController.js";
import { listMyRequests, createMyRequest } from "../controllers/educationRequestsController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getStudentHub));
router.get("/timetable", asyncHandler(getStudentTimetableHandler));
router.get("/dashboard", asyncHandler(getStudentDashboard));
router.get("/calendar", asyncHandler(getStudentCalendar));
router.get("/assignments", asyncHandler(listStudentAssignments));
router.get("/assignments/:assignmentId", asyncHandler(getStudentAssignment));
router.post("/assignments/:assignmentId/submit", asyncHandler(submitAssignment));
router.get("/grades", asyncHandler(getStudentGrades));
router.get("/exams", asyncHandler(listStudentExams));
router.get("/attendance", asyncHandler(getStudentAttendance));
router.get("/documents", asyncHandler(listStudentDocuments));
router.get("/notifications", asyncHandler(listStudentNotifications));
router.patch("/notifications/:id/read", asyncHandler(markNotificationRead));
router.post("/notifications/read-all", asyncHandler(markAllNotificationsRead));
router.get("/family", asyncHandler(getStudentFamilyHub));
router.post("/messages/parent-thread", asyncHandler(ensureStudentParentThread));
router.post("/messages/teacher-thread", asyncHandler(ensureStudentTeacherThread));
router.get("/requests", asyncHandler(listMyRequests));
router.post("/requests", asyncHandler(createMyRequest));

export default router;
