import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import {
  getHub,
  patchTask,
  postPlan,
  patchRevisionStatus,
  postNotificationsRead,
} from "../controllers/architectTechnicianController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getHub));
router.patch("/tasks/:taskId", asyncHandler(patchTask));
router.post("/plans", asyncHandler(postPlan));
router.patch("/revisions/:revisionId", asyncHandler(patchRevisionStatus));
router.post("/notifications/read", asyncHandler(postNotificationsRead));

export default router;
