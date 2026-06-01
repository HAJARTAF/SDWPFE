import mongoose from "mongoose";
import crypto from "crypto";
import { ALL_ROLES, ROLES } from "../utils/roles.js";
import { ALL_WORKSPACE_ROLES, WORKSPACE_ROLES } from "../utils/permissions.js";

/**
 * Invitation = pending offer for someone to join a tenant.
 *
 * Lifecycle:
 *   pending  →  accepted  (user clicked the link and created an account)
 *   pending  →  revoked   (admin cancelled before acceptance)
 *   pending  →  expired   (TTL passed without acceptance)
 *
 * The accept flow is keyed by `token` — a long, opaque, single-use string
 * that gets embedded in the invitation URL we email out.
 */

/** Pre-filled HR profile applied when the invitee accepts (HR sector). */
const invitationHrProfileSchema = new mongoose.Schema(
  {
    fullName: { type: String, trim: true, default: "" },
    position: { type: String, trim: true, default: "" },
    baseSalary: { type: Number, min: 0, default: 0 },
    monthlyBonus: { type: Number, min: 0, default: 0 },
    monthlyDeductions: { type: Number, min: 0, default: 0 },
    currency: { type: String, trim: true, default: "USD", maxlength: 8 },
    paymentNotes: { type: String, default: "", maxlength: 2000 },
  },
  { _id: false },
);

const invitationWorkspaceAccessSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    workspaceRole: {
      type: String,
      enum: ALL_WORKSPACE_ROLES,
      default: WORKSPACE_ROLES.MEMBER,
    },
    permissions: { type: [String], default: undefined },
    dashboardVisibility: { type: [String], default: undefined },
    responsibilities: { type: [String], default: undefined },
  },
  { _id: false }
);

const invitationSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "invalid email format"],
    },
    name: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    // The platform-level role the user will receive on acceptance.
    role: {
      type: String,
      enum: ALL_ROLES,
      default: ROLES.CONTRIBUTOR,
    },
    /**
     * Workspaces the invitee will be granted access to immediately on acceptance.
     * Each entry can override the default permissions/visibility for its role.
     */
    workspaceAccess: {
      type: [invitationWorkspaceAccessSchema],
      default: [],
    },
    /** Optional HR employee fields to create on acceptance. */
    hrProfile: { type: invitationHrProfileSchema, default: undefined },
    token: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    acceptedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["pending", "accepted", "revoked", "expired"],
      default: "pending",
      index: true,
    },
  },
  { timestamps: true }
);

// Only one PENDING invitation per (tenant, email) — duplicate invites are noise.
// Older accepted/revoked invitations don't conflict thanks to the partial filter.
invitationSchema.index(
  { tenantId: 1, email: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } }
);

invitationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    // Never expose the raw token in list responses — only on creation.
    delete ret.token;
  },
});

/** Generate a cryptographically strong, URL-safe token. */
invitationSchema.statics.generateToken = function generateToken() {
  return crypto.randomBytes(32).toString("hex");
};

/** True if the invitation is still actionable. */
invitationSchema.methods.isUsable = function isUsable() {
  return this.status === "pending" && this.expiresAt > new Date();
};

export const Invitation = mongoose.model("Invitation", invitationSchema);
