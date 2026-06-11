import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  getAdminHub,
  getAdminHierarchy,
  createGradeLevel,
  createGroup,
  deleteGroup,
  getGroupDetail,
  assignGroupMember,
  listAdminStudents,
  listAdminTeachers,
  listAdminParents,
  createParentForStudent,
  linkParentStudent,
  getAdminAttendance,
  getAdminExams,
  getAdminAnalytics,
  createAdminAnnouncement,
  getAdminCalendar,
  createAdminCalendarEvent,
  updateAdminMember,
  removeAdminMember,
  deleteParentLink,
  getAttendanceGrades,
  getAttendanceWeekly,
  getExamsGrouped,
  createAdminExam,
  patchAdminExam,
  deleteAdminExam,
  listAdminRequests,
  reviewAdminRequest,
  validateAdminGrade,
  createEducationPerson,
  resetEducationPersonPassword,
  updateParentLink,
  getAdminTimetable,
  getAdminTeacherTimetable,
  updateAdminTeacherTimetable,
  updateGroupSchedule,
  updateGroup,
  transferStudent,
  listPendingGrades,
  exportAdminGradesExcel,
  previewImportAdminGrades,
  applyImportAdminGrades,
} from "../controllers/adminEducationController.js";
import { gradeExcelUpload } from "../middleware/gradeExcelUpload.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getAdminHub));
router.get("/hierarchy", asyncHandler(getAdminHierarchy));
router.post("/grades", asyncHandler(createGradeLevel));
router.post("/groups", asyncHandler(createGroup));
router.get("/groups/:groupId", asyncHandler(getGroupDetail));
router.patch("/groups/:groupId", asyncHandler(updateGroup));
router.delete("/groups/:groupId", asyncHandler(deleteGroup));
router.patch("/groups/:groupId/schedule", asyncHandler(updateGroupSchedule));
router.post("/groups/:groupId/members", asyncHandler(assignGroupMember));
router.get("/timetable", asyncHandler(getAdminTimetable));
router.get("/teacher-timetable", asyncHandler(getAdminTeacherTimetable));
router.patch("/teachers/:teacherId/timetable", asyncHandler(updateAdminTeacherTimetable));
router.post("/students/transfer", asyncHandler(transferStudent));
router.get("/students", asyncHandler(listAdminStudents));
router.get("/teachers", asyncHandler(listAdminTeachers));
router.get("/parents", asyncHandler(listAdminParents));
router.post("/parents", asyncHandler(createParentForStudent));
router.post("/parents/link", asyncHandler(linkParentStudent));
router.patch("/parents/:relationId", asyncHandler(updateParentLink));
router.get("/attendance", asyncHandler(getAdminAttendance));
router.get("/attendance/grades", asyncHandler(getAttendanceGrades));
router.get("/attendance/weekly", asyncHandler(getAttendanceWeekly));
router.get("/exams", asyncHandler(getAdminExams));
router.get("/exams/grouped", asyncHandler(getExamsGrouped));
router.post("/exams", asyncHandler(createAdminExam));
router.patch("/exams/:examId", asyncHandler(patchAdminExam));
router.delete("/exams/:examId", asyncHandler(deleteAdminExam));
router.post("/people", asyncHandler(createEducationPerson));
router.patch("/people/:userId/password", asyncHandler(resetEducationPersonPassword));
router.patch("/members", asyncHandler(updateAdminMember));
router.delete("/members", asyncHandler(removeAdminMember));
router.delete("/parents/:relationId", asyncHandler(deleteParentLink));
router.get("/requests", asyncHandler(listAdminRequests));
router.patch("/requests/:id", asyncHandler(reviewAdminRequest));
router.get("/grades/pending", asyncHandler(listPendingGrades));
router.get("/grades/export", asyncHandler(exportAdminGradesExcel));
router.post(
  "/grades/import/preview",
  gradeExcelUpload.single("file"),
  asyncHandler(previewImportAdminGrades),
);
router.post("/grades/import/apply", asyncHandler(applyImportAdminGrades));
router.patch("/grades/:gradeId/validate", asyncHandler(validateAdminGrade));
router.get("/analytics", asyncHandler(getAdminAnalytics));
router.post("/announcements", asyncHandler(createAdminAnnouncement));
router.get("/calendar", asyncHandler(getAdminCalendar));
router.post("/calendar", asyncHandler(createAdminCalendarEvent));

export default router;
