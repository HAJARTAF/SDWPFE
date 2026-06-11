import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  getHub,
  listProjects,
  createProject,
  updateProject,
  deleteProject,
  listSprints,
  createSprint,
  updateSprint,
  listTasks,
  createTask,
  updateTask,
  addTaskComment,
  listBugs,
  createBug,
  updateBug,
  listDeployments,
  createDeployment,
  listRoadmap,
  createRoadmapItem,
  updateRoadmapItem,
  listKpis,
  createKpi,
  updateKpi,
  deleteKpi,
  listDailyLogs,
  upsertDailyLog,
  listMeetings,
  createMeeting,
  updateMeeting,
  listDocuments,
  createDocument,
  uploadDocument,
  listNotifications,
  markNotificationsRead,
  listActivity,
  generateInvestorReport,
  generateProjectReport,
  listTeams,
  createTeam,
  updateTeam,
  deleteTeam,
  assignProjectToTeam,
  ensureProjectConversation,
  listPresence,
} from "../controllers/startupController.js";
import { startupDocumentUpload } from "../middleware/startupUploadMiddleware.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getHub));
router.get("/projects", asyncHandler(listProjects));
router.post("/projects", asyncHandler(createProject));
router.patch("/projects/:projectId", asyncHandler(updateProject));
router.post("/projects/:projectId/conversation", asyncHandler(ensureProjectConversation));
router.delete("/projects/:projectId", asyncHandler(deleteProject));
router.post("/projects/:projectId/reports", asyncHandler(generateProjectReport));
router.get("/sprints", asyncHandler(listSprints));
router.post("/sprints", asyncHandler(createSprint));
router.patch("/sprints/:sprintId", asyncHandler(updateSprint));
router.get("/tasks", asyncHandler(listTasks));
router.post("/tasks", asyncHandler(createTask));
router.patch("/tasks/:taskId", asyncHandler(updateTask));
router.post("/tasks/:taskId/comments", asyncHandler(addTaskComment));
router.get("/bugs", asyncHandler(listBugs));
router.post("/bugs", asyncHandler(createBug));
router.patch("/bugs/:bugId", asyncHandler(updateBug));
router.get("/deployments", asyncHandler(listDeployments));
router.post("/deployments", asyncHandler(createDeployment));
router.get("/roadmap", asyncHandler(listRoadmap));
router.post("/roadmap", asyncHandler(createRoadmapItem));
router.patch("/roadmap/:roadmapId", asyncHandler(updateRoadmapItem));
router.get("/kpis", asyncHandler(listKpis));
router.post("/kpis", asyncHandler(createKpi));
router.patch("/kpis/:kpiId", asyncHandler(updateKpi));
router.delete("/kpis/:kpiId", asyncHandler(deleteKpi));
router.get("/daily-logs", asyncHandler(listDailyLogs));
router.post("/daily-logs", asyncHandler(upsertDailyLog));
router.get("/meetings", asyncHandler(listMeetings));
router.post("/meetings", asyncHandler(createMeeting));
router.patch("/meetings/:meetingId", asyncHandler(updateMeeting));
router.get("/documents", asyncHandler(listDocuments));
router.post("/documents", asyncHandler(createDocument));
router.post(
  "/documents/upload",
  startupDocumentUpload.single("file"),
  asyncHandler(uploadDocument),
);
router.get("/notifications", asyncHandler(listNotifications));
router.post("/notifications/read", asyncHandler(markNotificationsRead));
router.get("/activity", asyncHandler(listActivity));
router.post("/reports/investor", asyncHandler(generateInvestorReport));
router.get("/teams", asyncHandler(listTeams));
router.post("/teams", asyncHandler(createTeam));
router.patch("/teams/:teamId", asyncHandler(updateTeam));
router.delete("/teams/:teamId", asyncHandler(deleteTeam));
router.post("/teams/:teamId/assign-project", asyncHandler(assignProjectToTeam));
router.get("/presence", asyncHandler(listPresence));

export default router;
