import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import {
  getHub,
  getProject,
  clientFeedback,
  postComment,
  markNotificationsRead,
} from "../controllers/designClientController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getHub));
router.get("/projects/:projectId", asyncHandler(getProject));
router.post("/approvals/:approvalId/feedback", asyncHandler(clientFeedback));
router.post("/approvals/:approvalId/comments", asyncHandler(postComment));
router.post("/notifications/read", asyncHandler(markNotificationsRead));

export default router;
