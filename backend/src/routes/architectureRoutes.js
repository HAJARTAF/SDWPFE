/**
 * Routes REST du secteur Architecture — projets, tâches, documents et calendrier.
 *
 * Préfixe monté : /api/workspaces/:workspaceId/architecture/projects
 */
import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  postProject,
  getProject,
  postProjectTask,
  postProjectDocument,
  getProjectCalendar,
} from "../controllers/architectureProjectController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

/** POST /api/workspaces/:workspaceId/architecture/projects */
router.post("/", asyncHandler(postProject));

/** GET /api/workspaces/:workspaceId/architecture/projects/:projectId */
router.get("/:projectId", asyncHandler(getProject));

/** POST /api/workspaces/:workspaceId/architecture/projects/:projectId/tasks */
router.post("/:projectId/tasks", asyncHandler(postProjectTask));

/** POST /api/workspaces/:workspaceId/architecture/projects/:projectId/documents */
router.post("/:projectId/documents", asyncHandler(postProjectDocument));

/** GET /api/workspaces/:workspaceId/architecture/projects/:projectId/calendar */
router.get("/:projectId/calendar", asyncHandler(getProjectCalendar));

export default router;
