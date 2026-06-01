import { Router } from "express";
import {
  createWorkspace, listWorkspaces, getWorkspace,
  updateWorkspace, archiveWorkspace,
  addMember, listMembers, updateMember, removeMember,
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
import designAgencyRoutes from "./designAgencyRoutes.js";
import designProjectManagerRoutes from "./designProjectManagerRoutes.js";
import designWorkflowRoutes from "./designWorkflowRoutes.js";
import designApprovalRoutes from "./designApprovalRoutes.js";
import marketingBudgetRoutes from "./marketingBudgetRoutes.js";
import socialMediaRoutes from "./socialMediaRoutes.js";
import graphicDesignerRoutes from "./graphicDesignerRoutes.js";
import designClientRoutes from "./designClientRoutes.js";
import designFoundationRoutes from "./designFoundationRoutes.js";
import startupRoutes from "./startupRoutes.js";
import hrRoutes from "./hrRoutes.js";
import architectureRoutes from "./architectureRoutes.js";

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
router.use("/:workspaceId/hr", hrRoutes);
router.use("/:workspaceId/architecture/projects", architectureRoutes);
// Design sub-routers (specific paths before the generic /design router)
router.use("/:workspaceId/design", designFoundationRoutes);
router.use("/:workspaceId/design/marketing", marketingBudgetRoutes);
router.use("/:workspaceId/design/social", socialMediaRoutes);
router.use("/:workspaceId/design/designer", graphicDesignerRoutes);
router.use("/:workspaceId/design/client", designClientRoutes);
router.use("/:workspaceId/design/pm", designProjectManagerRoutes);
router.use("/:workspaceId/design/workflow", designWorkflowRoutes);
router.use("/:workspaceId/design/approvals", designApprovalRoutes);
router.use("/:workspaceId/design", designAgencyRoutes);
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
