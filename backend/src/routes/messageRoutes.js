import { Router } from "express";
import {
  listConversations, createConversation, getWorkspaceConversation,
  listWorkspaceChannels, ensureWorkspaceChannel,
  listMessages, sendMessage, markRead, loadConversation,
} from "../controllers/messageController.js";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(protect, extractTenant, requireTenant);

// Conversation collection
router.get("/", asyncHandler(listConversations));
router.post("/", asyncHandler(createConversation));

// Workspace-wide chat lookup (helper)
router.get("/workspace/:workspaceId", asyncHandler(getWorkspaceConversation));
router.get("/workspace/:workspaceId/channels", asyncHandler(listWorkspaceChannels));
router.post("/workspace/:workspaceId/channels", asyncHandler(ensureWorkspaceChannel));

// Messages within a specific conversation
router.get("/:conversationId/messages", loadConversation, asyncHandler(listMessages));
router.post("/:conversationId/messages", loadConversation, asyncHandler(sendMessage));
router.post("/:conversationId/read", loadConversation, asyncHandler(markRead));

export default router;
