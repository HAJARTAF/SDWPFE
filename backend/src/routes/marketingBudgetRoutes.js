import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import {
  getHub,
  getBudget,
  getFinancial,
  getReport,
  postGenerateReport,
  postPlan,
  patchPlan,
  postDuplicatePlan,
  patchArchivePlan,
  postLaunchWorkflow,
  postCampaign,
  patchCampaign,
  patchCampaignBudget,
  putDepartmentBudgets,
  putStrategy,
  postCalendarEvent,
  postReport,
  postApproval,
  patchApproval,
  postResource,
  patchBudgetRequestReview,
  getContentCalendar,
  postContentPost,
  postCreativeRequest,
} from "../controllers/marketingManagerController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getHub));
router.get("/financial", asyncHandler(getFinancial));
router.get("/budget", asyncHandler(getBudget));
router.get("/reports/:id", asyncHandler(getReport));
router.post("/reports/generate", asyncHandler(postGenerateReport));
router.post("/plans", asyncHandler(postPlan));
router.patch("/plans/:id", asyncHandler(patchPlan));
router.post("/plans/:id/duplicate", asyncHandler(postDuplicatePlan));
router.patch("/plans/:id/archive", asyncHandler(patchArchivePlan));
router.post("/campaigns/:campaignId/launch-workflow", asyncHandler(postLaunchWorkflow));
router.post("/campaigns", asyncHandler(postCampaign));
router.patch("/campaigns/:id", asyncHandler(patchCampaign));
router.patch("/campaigns/:id/budget", asyncHandler(patchCampaignBudget));
router.put("/campaigns/:id/department-budgets", asyncHandler(putDepartmentBudgets));
router.put("/campaigns/:campaignId/strategy", asyncHandler(putStrategy));
router.get("/content-calendar", asyncHandler(getContentCalendar));
router.post("/content-posts", asyncHandler(postContentPost));
router.post("/creative-requests", asyncHandler(postCreativeRequest));
router.post("/calendar-events", asyncHandler(postCalendarEvent));
router.post("/reports", asyncHandler(postReport));
router.post("/approvals", asyncHandler(postApproval));
router.patch("/approvals/:id", asyncHandler(patchApproval));
router.post("/resources", asyncHandler(postResource));
router.patch("/budget-requests/:id", asyncHandler(patchBudgetRequestReview));

export default router;
