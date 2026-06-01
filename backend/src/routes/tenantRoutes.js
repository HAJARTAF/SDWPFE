import { Router } from "express";
import { getCurrentTenant, createTenant } from "../controllers/tenantController.js";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// All tenant routes require auth.
router.use(protect);

// SuperAdmin only — creates an empty tenant
router.post("/create", asyncHandler(createTenant));

// Anyone authenticated — returns their own tenant
router.get("/current", extractTenant, requireTenant, asyncHandler(getCurrentTenant));

export default router;
