import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import {
  getSocialHub,
  getSocialBudget,
  postCreateScheduled,
  patchScheduled,
  postDuplicate,
  deleteScheduled,
  postPlatformAllocation,
  postContentPromotion,
  postSpending,
  postBudgetRequest,
  postCreativeRequest,
  patchCreativeRequest,
  postNotificationsRead,
} from "../controllers/socialMediaController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getSocialHub));
router.get("/budget", asyncHandler(getSocialBudget));
router.post("/platform-allocations", asyncHandler(postPlatformAllocation));
router.post("/posts/:id/promotion", asyncHandler(postContentPromotion));
router.post("/spending", asyncHandler(postSpending));
router.post("/budget-requests", asyncHandler(postBudgetRequest));
router.post("/posts", asyncHandler(postCreateScheduled));
router.patch("/posts/:id", asyncHandler(patchScheduled));
router.post("/posts/:id/duplicate", asyncHandler(postDuplicate));
router.delete("/posts/:id", asyncHandler(deleteScheduled));
router.post("/creative-requests", asyncHandler(postCreativeRequest));
router.patch("/creative-requests/:id", asyncHandler(patchCreativeRequest));
router.post("/notifications/read", asyncHandler(postNotificationsRead));

export default router;
