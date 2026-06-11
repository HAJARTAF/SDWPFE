import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember, requirePermission } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { PERMISSIONS } from "../utils/permissions.js";
import {
  listRoadmaps,
  createRoadmap,
  updateRoadmap,
  deleteRoadmap,
  addPhase,
  updatePhase,
  deletePhase,
  addItem,
  updateItem,
  deleteItem,
  addComment,
} from "../controllers/roadmapController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/", requirePermission(PERMISSIONS.ROADMAP_READ), asyncHandler(listRoadmaps));
router.post("/", requirePermission(PERMISSIONS.ROADMAP_MANAGE), asyncHandler(createRoadmap));
router.patch("/:id", requirePermission(PERMISSIONS.ROADMAP_MANAGE), asyncHandler(updateRoadmap));
router.delete("/:id", requirePermission(PERMISSIONS.ROADMAP_MANAGE), asyncHandler(deleteRoadmap));

router.post("/:id/phases", requirePermission(PERMISSIONS.ROADMAP_WRITE), asyncHandler(addPhase));
router.patch(
  "/:id/phases/:phaseId",
  requirePermission(PERMISSIONS.ROADMAP_WRITE),
  asyncHandler(updatePhase),
);
router.delete(
  "/:id/phases/:phaseId",
  requirePermission(PERMISSIONS.ROADMAP_WRITE),
  asyncHandler(deletePhase),
);

router.post(
  "/:id/phases/:phaseId/items",
  requirePermission(PERMISSIONS.ROADMAP_WRITE),
  asyncHandler(addItem),
);
router.patch(
  "/:id/phases/:phaseId/items/:itemId",
  requirePermission(PERMISSIONS.ROADMAP_CONTRIBUTE),
  asyncHandler(updateItem),
);
router.delete(
  "/:id/phases/:phaseId/items/:itemId",
  requirePermission(PERMISSIONS.ROADMAP_WRITE),
  asyncHandler(deleteItem),
);

router.post(
  "/:id/items/:itemId/comments",
  requirePermission(PERMISSIONS.ROADMAP_CONTRIBUTE),
  asyncHandler(addComment),
);

export default router;
