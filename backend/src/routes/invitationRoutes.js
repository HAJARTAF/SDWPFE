import { Router } from "express";
import {
  createInvitation, listInvitations, revokeInvitation,
  getInvitationByToken, acceptInvitation,
} from "../controllers/invitationController.js";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// --- Public (no auth) — used by the invitation accept page ---
router.get("/by-token/:token", asyncHandler(getInvitationByToken));
router.post("/accept", asyncHandler(acceptInvitation));

// --- Authenticated, tenant-scoped ---
router.use(protect, extractTenant, requireTenant);
router.post("/", asyncHandler(createInvitation));
router.get("/", asyncHandler(listInvitations));
router.delete("/:id", asyncHandler(revokeInvitation));

export default router;
