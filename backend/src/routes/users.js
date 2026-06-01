/**
 * Routes CRUD User legacy (tutoriel MongoDB / REST).
 *
 * ATTENTION — ces endpoints existaient sans authentification (faille critique).
 * Toutes les routes sont désormais protégées par JWT + isolation tenant.
 *
 * Préférer en production :
 *   - POST   → /api/auth/register
 *   - GET    → /api/users
 *   - PATCH  → /api/users/:id/role
 *   - DELETE → /api/users/:id
 *
 * Montage : app.use("/users", usersRoutes)
 */
import { Router } from "express";
import {
  listUsers,
  getUserById,
} from "../controllers/crudUserController.js";
import { protect } from "../middleware/authMiddleware.js";
import { extractTenant, requireTenant } from "../middleware/tenantMiddleware.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

// Lecture tenant-scopée — authentification + contexte locataire obligatoires.
router.use(protect, extractTenant, requireTenant);

router.get("/", asyncHandler(listUsers));
router.get("/:id", asyncHandler(getUserById));

/*
 * Routes de mutation désactivées — obsolètes et dangereuses pour la démo SDW.
 * Elles permettaient la création de SuperAdmin sans auth et des CRUD cross-tenant.
 *
 * router.post("/", protect, extractTenant, requireTenant, requireRole(ROLES.ADMIN), asyncHandler(createUser));
 * router.put("/:id", protect, extractTenant, requireTenant, requireRole(ROLES.ADMIN), asyncHandler(updateUser));
 * router.delete("/:id", protect, extractTenant, requireTenant, requireRole(ROLES.ADMIN), asyncHandler(deleteUser));
 */

export default router;
