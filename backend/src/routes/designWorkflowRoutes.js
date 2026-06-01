import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import {
  getCalendar,
  getTeam,
  createEntry,
  updateEntry,
  listDailyReports,
  createDailyReport,
  postTaskProgress,
  postComment,
  getAnalytics,
  assignPmNote,
} from "../controllers/designWorkflowController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/calendar", asyncHandler(getCalendar));
router.get("/team", asyncHandler(getTeam));
router.get("/analytics/workflow", asyncHandler(getAnalytics));

router.get("/entries", asyncHandler(getCalendar));
router.post("/entries", asyncHandler(createEntry));
router.patch("/entries/:entryId", asyncHandler(updateEntry));

router.get("/daily-reports", asyncHandler(listDailyReports));
router.post("/daily-reports", asyncHandler(createDailyReport));

router.post("/tasks/:taskId/progress", asyncHandler(postTaskProgress));
router.post("/comments", asyncHandler(postComment));
router.post("/assign", asyncHandler(assignPmNote));

export default router;
