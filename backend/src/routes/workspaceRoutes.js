import { Router } from "express";
import {
  createWorkspace, listWorkspaces, getWorkspace,
  updateWorkspace, archiveWorkspace,
  addMember, listMembers, updateMember, removeMember,
  searchWorkspace,
} from "../controllers/workspaceController.js";
import {
  listWorkspaceChannels,
  ensureWorkspaceChannel,
} from "../controllers/messageController.js";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { loadWorkspace, requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import studentEducationRoutes from "./studentEducationRoutes.js";
import teacherEducationRoutes from "./teacherEducationRoutes.js";
import parentEducationRoutes from "./parentEducationRoutes.js";
import adminEducationRoutes from "./adminEducationRoutes.js";
import customProductivityRoutes from "./customProductivityRoutes.js";
import startupRoutes from "./startupRoutes.js";
import roadmapRoutes from "./roadmapRoutes.js";
import hrRoutes from "./hrRoutes.js";

const router = Router();

// Every workspace route requires auth + a resolved tenant context.
router.use(protect, extractTenant, requireTenant);

// Workspace CRUD (collection)
router.post("/", asyncHandler(createWorkspace));
router.get("/", asyncHandler(listWorkspaces));

// Messaging channels (must be before generic /:workspaceId if paths overlap)
router.get(
  "/:workspaceId/channels",
  loadWorkspace,
  requireWorkspaceMember,
  asyncHandler(listWorkspaceChannels)
);
router.post(
  "/:workspaceId/channels",
  loadWorkspace,
  requireWorkspaceMember,
  asyncHandler(ensureWorkspaceChannel)
);

// Education — student-scoped data (assignments, grades, calendar, …)
router.use("/:workspaceId/student", studentEducationRoutes);
router.use("/:workspaceId/teacher", teacherEducationRoutes);
router.use("/:workspaceId/parent", parentEducationRoutes);
router.use("/:workspaceId/admin", adminEducationRoutes);
router.use("/:workspaceId/custom", customProductivityRoutes);
router.use("/:workspaceId/startup", startupRoutes);
router.use("/:workspaceId/roadmap", roadmapRoutes);
router.get(
  "/:workspaceId/search",
  loadWorkspace,
  requireWorkspaceMember,
  asyncHandler(searchWorkspace),
);
router.use("/:workspaceId/hr", hrRoutes);
// Workspace CRUD (item) — loadWorkspace resolves :workspaceId
router.get("/:workspaceId", loadWorkspace, requireWorkspaceMember, asyncHandler(getWorkspace));
router.patch("/:workspaceId", loadWorkspace, asyncHandler(updateWorkspace));
router.delete("/:workspaceId", loadWorkspace, asyncHandler(archiveWorkspace));

// Membership
router.get("/:workspaceId/members", loadWorkspace, requireWorkspaceMember, asyncHandler(listMembers));
router.post("/:workspaceId/members", loadWorkspace, asyncHandler(addMember));
router.patch("/:workspaceId/members/:userId", loadWorkspace, asyncHandler(updateMember));
router.delete("/:workspaceId/members/:userId", loadWorkspace, asyncHandler(removeMember));

export default router;
