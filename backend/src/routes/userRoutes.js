import { Router } from "express";
import {
  listUsers, getUser, listMyWorkspaces, getMyHub, getMyCatalog,
  updateUserRole, removeUser,
} from "../controllers/userController.js";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(protect, extractTenant, requireTenant);

router.get("/", asyncHandler(listUsers));
router.get("/me/workspaces", asyncHandler(listMyWorkspaces));
router.get("/me/hub", asyncHandler(getMyHub));
router.get("/me/catalog", asyncHandler(getMyCatalog));
router.get("/:id", asyncHandler(getUser));
router.patch("/:id/role", asyncHandler(updateUserRole));
router.delete("/:id", asyncHandler(removeUser));

export default router;
