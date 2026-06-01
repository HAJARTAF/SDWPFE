import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import {
  getHub,
  patchTask,
  postUpload,
  postUploadVersion,
  postFeedback,
  postApproval,
  postNotificationsRead,
  postTaskComment,
} from "../controllers/graphicDesignerController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getHub));
router.patch("/tasks/:taskId", asyncHandler(patchTask));
router.post("/tasks/:taskId/comments", asyncHandler(postTaskComment));
router.post("/uploads", asyncHandler(postUpload));
router.post("/uploads/:uploadId/versions", asyncHandler(postUploadVersion));
router.post("/feedback", asyncHandler(postFeedback));
router.post("/approvals", asyncHandler(postApproval));
router.post("/notifications/read", asyncHandler(postNotificationsRead));

export default router;
