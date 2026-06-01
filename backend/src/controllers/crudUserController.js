/**
 * Simple User CRUD (beginner / REST tutorial).
 *
 * Mounted at `/users` — no JWT required. Uses the same User model as the
 * main SDW app (`/api/users` is tenant-scoped and authenticated).
 *
 * For production apps, prefer `/api/auth/register` and `/api/users` instead.
 */
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { ROLES } from "../utils/roles.js";

/** POST /users — create a user */
export async function createUser(req, res) {
  const { name, email, password, role, tenantId } = req.body || {};

  if (!name?.trim() || !email?.trim() || !password) {
    throw ApiError.badRequest("name, email, and password are required");
  }
  if (String(password).length < 8) {
    throw ApiError.badRequest("password must be at least 8 characters");
  }

  // Tutorial default: SuperAdmin needs no tenantId. Pass tenantId + role for real tenants.
  const resolvedRole = role || ROLES.SUPER_ADMIN;

  const user = await User.create({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password,
    role: resolvedRole,
    ...(tenantId ? { tenantId } : {}),
  });

  return res.status(201).json({
    message: "User created successfully",
    user: user.toJSON(),
  });
}

/** GET /users — liste les utilisateurs du tenant courant (SuperAdmin : tous) */
export async function listUsers(req, res) {
  const filter =
    req.user.role === ROLES.SUPER_ADMIN && !req.tenantId
      ? {}
      : { tenantId: req.tenantId ?? req.user.tenantId };

  const users = await User.find(filter).sort({ createdAt: -1 });
  return res.json({
    count: users.length,
    users: users.map((u) => u.toJSON()),
  });
}

/** GET /users/:id — get one user by id */
export async function getUserById(req, res) {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw ApiError.badRequest("Invalid user id");
  }

  const user = await User.findById(id);
  if (!user) throw ApiError.notFound("User not found");

  if (
    req.user.role !== ROLES.SUPER_ADMIN &&
    String(user.tenantId) !== String(req.tenantId ?? req.user.tenantId)
  ) {
    throw ApiError.notFound("User not found");
  }

  return res.json({ user: user.toJSON() });
}

/** PUT /users/:id — replace name / email / password (partial body allowed) */
export async function updateUser(req, res) {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw ApiError.badRequest("Invalid user id");
  }

  const user = await User.findById(id).select("+password");
  if (!user) throw ApiError.notFound("User not found");

  const { name, email, password } = req.body || {};
  if (name !== undefined) user.name = String(name).trim();
  if (email !== undefined) user.email = String(email).trim().toLowerCase();
  if (password !== undefined) user.password = password;

  await user.save();

  return res.json({
    message: "User updated successfully",
    user: user.toJSON(),
  });
}

/** DELETE /users/:id — remove a user */
export async function deleteUser(req, res) {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw ApiError.badRequest("Invalid user id");
  }

  const user = await User.findByIdAndDelete(id);
  if (!user) throw ApiError.notFound("User not found");

  return res.json({
    message: "User deleted successfully",
    user: user.toJSON(),
  });
}
