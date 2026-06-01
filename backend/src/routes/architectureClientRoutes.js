import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  getHub,
  patchRevision,
  postRequestAccess,
  postNotificationsRead,
} from "../controllers/architectureClientController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getHub));
router.patch("/revisions/:revisionId", asyncHandler(patchRevision));
router.post("/request-access", asyncHandler(postRequestAccess));
router.post("/notifications/read", asyncHandler(postNotificationsRead));

export default router;
