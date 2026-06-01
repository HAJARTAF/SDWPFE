import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import {
  listApprovals,
  getApproval,
  approveItem,
  rejectItem,
  requestRevision,
  postComment,
  createSubmission,
  listRevisions,
  pendingDeliverables,
  getAnalytics,
  clientFeedback,
} from "../controllers/designApprovalController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/", asyncHandler(listApprovals));
router.get("/revisions", asyncHandler(listRevisions));
router.get("/deliverables/pending", asyncHandler(pendingDeliverables));
router.get("/analytics/approvals", asyncHandler(getAnalytics));

router.post("/submissions", asyncHandler(createSubmission));

router.get("/:approvalId", asyncHandler(getApproval));
router.post("/:approvalId/approve", asyncHandler(approveItem));
router.post("/:approvalId/reject", asyncHandler(rejectItem));
router.post("/:approvalId/revision", asyncHandler(requestRevision));
router.post("/:approvalId/comments", asyncHandler(postComment));
router.post("/:approvalId/client-feedback", asyncHandler(clientFeedback));

export default router;
