import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { designProjectFileUpload } from "../middleware/designUploadMiddleware.js";
import {
  listProjects,
  createProject,
  getProject,
  updateProject,
  deleteProject,
  assignProjectUsers,
  listTasks,
  createTask,
  updateTask,
  moveTask,
  assignTask,
  commentOnTask,
  requestTaskApproval,
  listApprovals,
  approveItem,
  rejectItem,
  requestApprovalChanges,
  listFiles,
  uploadFile,
  createFileVersion,
  getFile,
  commentOnFile,
  createWorkflowLog,
  getTeamWorkflow,
  getActivity,
  listComments,
  createComment,
  updateComment,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getWorkspaceAnalytics,
  getProjectAnalytics,
} from "../controllers/designFoundationController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/projects", asyncHandler(listProjects));
router.post("/projects", asyncHandler(createProject));
router.get("/projects/:projectId", asyncHandler(getProject));
router.patch("/projects/:projectId", asyncHandler(updateProject));
router.delete("/projects/:projectId", asyncHandler(deleteProject));
router.post("/projects/:projectId/assign", asyncHandler(assignProjectUsers));
router.get("/projects/:projectId/analytics", asyncHandler(getProjectAnalytics));

router.get("/tasks", asyncHandler(listTasks));
router.post("/tasks", asyncHandler(createTask));
router.patch("/tasks/:taskId", asyncHandler(updateTask));
router.patch("/tasks/:taskId/move", asyncHandler(moveTask));
router.patch("/tasks/:taskId/assign", asyncHandler(assignTask));
router.post("/tasks/:taskId/comments", asyncHandler(commentOnTask));
router.post("/tasks/:taskId/approvals", asyncHandler(requestTaskApproval));

router.get("/approvals", asyncHandler(listApprovals));
router.post("/approvals/:approvalId/approve", asyncHandler(approveItem));
router.post("/approvals/:approvalId/reject", asyncHandler(rejectItem));
router.post("/approvals/:approvalId/request-changes", asyncHandler(requestApprovalChanges));

router.get("/files", asyncHandler(listFiles));
router.post("/files", designProjectFileUpload.single("file"), asyncHandler(uploadFile));
router.get("/files/:fileId", asyncHandler(getFile));
router.post("/files/:fileId/versions", designProjectFileUpload.single("file"), asyncHandler(createFileVersion));
router.post("/files/:fileId/comments", asyncHandler(commentOnFile));

router.get("/workflow/team", asyncHandler(getTeamWorkflow));
router.get("/workflow/activity", asyncHandler(getActivity));
router.post("/workflow/daily", asyncHandler(createWorkflowLog));

router.get("/comments", asyncHandler(listComments));
router.post("/comments", asyncHandler(createComment));
router.patch("/comments/:commentId", asyncHandler(updateComment));

router.get("/notifications", asyncHandler(listNotifications));
router.post("/notifications/read-all", asyncHandler(markAllNotificationsRead));
router.post("/notifications/:notificationId/read", asyncHandler(markNotificationRead));

router.get("/analytics", asyncHandler(getWorkspaceAnalytics));

export default router;
