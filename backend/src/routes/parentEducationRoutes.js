import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  getParentHub,
  getParentCalendar,
  listParentNotifications,
  markParentNotificationRead,
  markAllParentNotificationsRead,
  listParentTeachers,
  getParentTimetable,
  ensureParentTeacherThread,
} from "../controllers/parentEducationController.js";

const router = Router({ mergeParams: true });

router.use(protect, extractTenant, requireTenant, loadWorkspace, requireWorkspaceMember);

router.get("/hub", asyncHandler(getParentHub));
router.get("/calendar", asyncHandler(getParentCalendar));
router.get("/notifications", asyncHandler(listParentNotifications));
router.patch("/notifications/:id/read", asyncHandler(markParentNotificationRead));
router.post("/notifications/read-all", asyncHandler(markAllParentNotificationsRead));
router.get("/teachers", asyncHandler(listParentTeachers));
router.get("/timetable", asyncHandler(getParentTimetable));
router.post("/messages/teacher-thread", asyncHandler(ensureParentTeacherThread));

export default router;
