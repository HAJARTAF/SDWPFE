import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { hrDocumentUpload } from "../middleware/hrUploadMiddleware.js";
import {
  getHub,
  listEmployees,
  createEmployee,
  provisionEmployee,
  updateEmployee,
  deleteEmployee,
  getMyProfile,
  updateMyProfile,
  listAttendance,
  clockIn,
  clockOut,
  listLeaves,
  requestLeave,
  approveLeave,
  rejectLeave,
  cancelLeave,
  listPayroll,
  generatePayroll,
  markPayrollPaid,
  listDocuments,
  uploadDocument,
  archiveDocument,
  listRecruitments,
  createRecruitment,
  listCandidates,
  createCandidate,
  updateCandidate,
  listHrRequests,
  createHrRequest,
  reviewHrRequest,
  listEvaluations,
  createEvaluation,
  listTasks,
  createTask,
  updateTask,
  listAnnouncements,
  createAnnouncement,
  listMeetings,
  createMeeting,
  listDepartments,
  createDepartment,
  listNotifications,
  markNotificationsRead,
  getAnalytics,
  listAuditEvents,
} from "../controllers/hrController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getHub));
router.get("/analytics", asyncHandler(getAnalytics));
router.get("/audit", asyncHandler(listAuditEvents));

router.get("/employees", asyncHandler(listEmployees));
router.post("/employees", asyncHandler(createEmployee));
router.post("/employees/provision", asyncHandler(provisionEmployee));
router.patch("/employees/:employeeId", asyncHandler(updateEmployee));
router.delete("/employees/:employeeId", asyncHandler(deleteEmployee));
router.get("/profile", asyncHandler(getMyProfile));
router.patch("/profile", asyncHandler(updateMyProfile));

router.get("/attendance", asyncHandler(listAttendance));
router.post("/attendance/clock-in", asyncHandler(clockIn));
router.post("/attendance/clock-out", asyncHandler(clockOut));

router.get("/leaves", asyncHandler(listLeaves));
router.post("/leaves", asyncHandler(requestLeave));
router.post("/leaves/:leaveId/approve", asyncHandler(approveLeave));
router.post("/leaves/:leaveId/reject", asyncHandler(rejectLeave));
router.post("/leaves/:leaveId/cancel", asyncHandler(cancelLeave));

router.get("/payroll", asyncHandler(listPayroll));
router.post("/payroll/generate", asyncHandler(generatePayroll));
router.post("/payroll/:payrollId/mark-paid", asyncHandler(markPayrollPaid));

router.get("/documents", asyncHandler(listDocuments));
router.post("/documents/upload", hrDocumentUpload.single("file"), asyncHandler(uploadDocument));
router.post("/documents/:documentId/archive", asyncHandler(archiveDocument));

router.get("/recruitment", asyncHandler(listRecruitments));
router.post("/recruitment", asyncHandler(createRecruitment));
router.get("/candidates", asyncHandler(listCandidates));
router.post("/candidates", asyncHandler(createCandidate));
router.patch("/candidates/:candidateId", asyncHandler(updateCandidate));

router.get("/requests", asyncHandler(listHrRequests));
router.post("/requests", asyncHandler(createHrRequest));
router.patch("/requests/:requestId", asyncHandler(reviewHrRequest));

router.get("/evaluations", asyncHandler(listEvaluations));
router.post("/evaluations", asyncHandler(createEvaluation));

router.get("/tasks", asyncHandler(listTasks));
router.post("/tasks", asyncHandler(createTask));
router.patch("/tasks/:taskId", asyncHandler(updateTask));

router.get("/announcements", asyncHandler(listAnnouncements));
router.post("/announcements", asyncHandler(createAnnouncement));

router.get("/meetings", asyncHandler(listMeetings));
router.post("/meetings", asyncHandler(createMeeting));

router.get("/departments", asyncHandler(listDepartments));
router.post("/departments", asyncHandler(createDepartment));

router.get("/notifications", asyncHandler(listNotifications));
router.post("/notifications/read", asyncHandler(markNotificationsRead));

export default router;
