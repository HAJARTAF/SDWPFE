import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  getEngineStatus,
  postProject,
  listProjects,
  getProject,
  patchProject,
  removeProject,
  postProjectUsers,
  postProjectTask,
  postProjectDocument,
  postProjectCalendar,
} from "../controllers/architectureProjectController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/engine/status", asyncHandler(getEngineStatus));
router.post("/", asyncHandler(postProject));
router.get("/", asyncHandler(listProjects));
router.get("/:projectId", asyncHandler(getProject));
router.patch("/:projectId", asyncHandler(patchProject));
router.delete("/:projectId", asyncHandler(removeProject));
router.post("/:projectId/users", asyncHandler(postProjectUsers));
router.post("/:projectId/tasks", asyncHandler(postProjectTask));
router.post("/:projectId/documents", asyncHandler(postProjectDocument));
router.post("/:projectId/calendar", asyncHandler(postProjectCalendar));

export default router;
