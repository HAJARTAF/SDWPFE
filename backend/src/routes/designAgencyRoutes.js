import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import {
  getHub,
  listProjects,
  createProject,
  getBoard,
  moveTask,
  listCalendar,
  listAssets,
  listCampaigns,
  listPosts,
  createPost,
  updatePost,
  listRevisions,
  updateRevision,
  createAsset,
  listSocialTasks,
  createSocialTask,
  updateSocialTask,
} from "../controllers/designAgencyController.js";
const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getHub));
router.get("/projects", asyncHandler(listProjects));
router.post("/projects", asyncHandler(createProject));
router.get("/projects/:projectId/board", asyncHandler(getBoard));
router.patch("/tasks/:taskId/move", asyncHandler(moveTask));
router.get("/calendar", asyncHandler(listCalendar));
router.get("/assets", asyncHandler(listAssets));
router.post("/assets", asyncHandler(createAsset));
router.get("/campaigns", asyncHandler(listCampaigns));
router.get("/posts", asyncHandler(listPosts));
router.post("/posts", asyncHandler(createPost));
router.patch("/posts/:id", asyncHandler(updatePost));
router.get("/social-tasks", asyncHandler(listSocialTasks));
router.post("/social-tasks", asyncHandler(createSocialTask));
router.patch("/social-tasks/:id", asyncHandler(updateSocialTask));
router.get("/revisions", asyncHandler(listRevisions));
router.patch("/revisions/:id", asyncHandler(updateRevision));

export default router;
