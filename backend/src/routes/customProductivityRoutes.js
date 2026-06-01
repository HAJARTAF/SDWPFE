import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  getHub,
  listProjects,
  createProject,
  getBoard,
  createList,
  createTask,
  updateTask,
  moveTaskHandler,
  listTasks,
  addComment,
  listCalendar,
  createCalendarEvent,
  listNotifications,
  markAllNotificationsRead,
  listDocuments,
  createDocument,
  uploadDocument,
  listWidgets,
  saveWidgets,
  addWidget,
} from "../controllers/customProductivityController.js";
import {
  getDailyLogs,
  postDailyLog,
  patchDailyLog,
  getResources,
  postResource,
  getApprovals,
  patchApproval,
  getComments,
  postComment,
  getActivity,
  getAnalyticsHandler,
  getProjectDetailHandler,
  postDocumentVersion,
  getDocumentVersions,
  getMemberCalendar,
} from "../controllers/customCollaborationController.js";
import { customDocumentUpload } from "../middleware/customUploadMiddleware.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getHub));
router.get("/projects", asyncHandler(listProjects));
router.post("/projects", asyncHandler(createProject));
router.get("/projects/:projectId/board", asyncHandler(getBoard));
router.post("/lists", asyncHandler(createList));
router.get("/tasks", asyncHandler(listTasks));
router.post("/tasks", asyncHandler(createTask));
router.patch("/tasks/:taskId", asyncHandler(updateTask));
router.patch("/tasks/:taskId/move", asyncHandler(moveTaskHandler));
router.post("/tasks/:taskId/comments", asyncHandler(addComment));
router.get("/calendar", asyncHandler(listCalendar));
router.post("/calendar", asyncHandler(createCalendarEvent));
router.get("/notifications", asyncHandler(listNotifications));
router.post("/notifications/read-all", asyncHandler(markAllNotificationsRead));
router.get("/documents", asyncHandler(listDocuments));
router.post("/documents", asyncHandler(createDocument));
router.post(
  "/documents/upload",
  customDocumentUpload.single("file"),
  asyncHandler(uploadDocument),
);
router.post(
  "/documents/:documentId/versions",
  customDocumentUpload.single("file"),
  asyncHandler(postDocumentVersion),
);
router.get("/documents/:documentId/versions", asyncHandler(getDocumentVersions));
router.get("/daily-logs", asyncHandler(getDailyLogs));
router.post("/daily-logs", asyncHandler(postDailyLog));
router.patch("/daily-logs/:logId", asyncHandler(patchDailyLog));
router.get("/resources", asyncHandler(getResources));
router.post("/resources", asyncHandler(postResource));
router.get("/approvals", asyncHandler(getApprovals));
router.patch("/approvals/:approvalId", asyncHandler(patchApproval));
router.get("/comments", asyncHandler(getComments));
router.post("/comments", asyncHandler(postComment));
router.get("/activity", asyncHandler(getActivity));
router.get("/analytics", asyncHandler(getAnalyticsHandler));
router.get("/projects/:projectId/detail", asyncHandler(getProjectDetailHandler));
router.get("/members/:userId/calendar", asyncHandler(getMemberCalendar));
router.get("/widgets", asyncHandler(listWidgets));
router.put("/widgets", asyncHandler(saveWidgets));
router.post("/widgets", asyncHandler(addWidget));

export default router;
