import { Router } from "express";
import { register, login, me, logout } from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// Public
router.post("/register", asyncHandler(register));
router.post("/login", asyncHandler(login));

// Authenticated
router.get("/me", protect, asyncHandler(me));
router.post("/logout", protect, asyncHandler(logout));

export default router;
