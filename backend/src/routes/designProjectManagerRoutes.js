import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import {
  getHub,
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  getKanban,
  createTask,
  updateTask,
  deleteTask,
  listProjectComments,
  moveTask,
  getCalendarReview,
  postCalendarComment,
  getWorkflow,
  getAnalytics,
  listClients,
  createClient,
  getClient,
  updateClient,
  archiveClient,
  getProjectCalendar,
  listDeliverables,
  createDeliverable,
  postComment,
  markNotificationsRead,
  getProjectDiscussion,
  postProjectDiscussion,
  pinProjectDiscussion,
  deleteProjectDiscussion,
  postProjectFile,
  postProjectFileComment,
  linkProjectClients,
} from "../controllers/designProjectManagerController.js";
import { designProjectFileUpload } from "../middleware/designUploadMiddleware.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getHub));
router.get("/analytics", asyncHandler(getAnalytics));
router.get("/workflow", asyncHandler(getWorkflow));
router.get("/calendar/review", asyncHandler(getCalendarReview));
router.post("/calendar/comments", asyncHandler(postCalendarComment));
router.post("/comments", asyncHandler(postComment));
router.patch("/notifications/read", asyncHandler(markNotificationsRead));

router.get("/clients", asyncHandler(listClients));
router.post("/clients", asyncHandler(createClient));
router.get("/clients/:clientId", asyncHandler(getClient));
router.patch("/clients/:clientId", asyncHandler(updateClient));
router.post("/clients/:clientId/archive", asyncHandler(archiveClient));

router.get("/deliverables", asyncHandler(listDeliverables));
router.post("/deliverables", asyncHandler(createDeliverable));

router.get("/projects", asyncHandler(listProjects));
router.post("/projects", asyncHandler(createProject));
router.post("/projects/:projectId/client-access", asyncHandler(linkProjectClients));
router.get("/projects/:projectId", asyncHandler(getProject));
router.get("/projects/:projectId/calendar", asyncHandler(getProjectCalendar));
router.patch("/projects/:projectId", asyncHandler(updateProject));
router.delete("/projects/:projectId", asyncHandler(deleteProject));
router.get("/projects/:projectId/discussion", asyncHandler(getProjectDiscussion));
router.post("/projects/:projectId/discussion", asyncHandler(postProjectDiscussion));
router.patch("/projects/:projectId/discussion/:messageId/pin", asyncHandler(pinProjectDiscussion));
router.delete("/projects/:projectId/discussion/:messageId", asyncHandler(deleteProjectDiscussion));
router.post(
  "/projects/:projectId/files",
  designProjectFileUpload.single("file"),
  asyncHandler(postProjectFile)
);
router.post("/projects/:projectId/files/comments", asyncHandler(postProjectFileComment));
router.get("/projects/:projectId/kanban", asyncHandler(getKanban));
router.post("/projects/:projectId/tasks", asyncHandler(createTask));
router.get("/projects/:projectId/comments", asyncHandler(listProjectComments));
router.patch("/tasks/:taskId", asyncHandler(updateTask));
router.delete("/tasks/:taskId", asyncHandler(deleteTask));
router.patch("/tasks/:taskId/move", asyncHandler(moveTask));

export default router;
