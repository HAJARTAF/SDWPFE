import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { ALL_ROLES, ROLES } from "../utils/roles.js";

/**
 * User document.
 *
 * - `password` is hashed via bcrypt in a pre-save hook and excluded from queries by default.
 * - `tenantId` is REQUIRED for every user except SuperAdmin (platform-level user).
 * - `email` is GLOBALLY unique (one account per email across the whole platform).
 *   This keeps the login flow unambiguous — we don't need a tenant slug at login.
 *   If you ever want to allow the same email in multiple tenants, switch to a
 *   compound `(tenantId, email)` index and require a tenant identifier at login.
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "name is required"],
      trim: true,
      maxlength: 80,
    },
    email: {
      type: String,
      required: [true, "email is required"],
      trim: true,
      lowercase: true,
      unique: true,
      match: [/^\S+@\S+\.\S+$/, "invalid email format"],
    },
    password: {
      type: String,
      required: [true, "password is required"],
      minlength: [8, "password must be at least 8 characters"],
      // Never return password by default — must opt in with .select("+password")
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ALL_ROLES,
        message: `role must be one of: ${ALL_ROLES.join(", ")}`,
      },
      default: ROLES.CONTRIBUTOR,
    },
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      // SuperAdmin can be tenant-less (platform user); enforced via validator below.
      required: function () {
        return this.role !== ROLES.SUPER_ADMIN;
      },
      index: true,
    },
  },
  { timestamps: true }
);

// Hash password whenever it changes (create, password reset, etc.)
userSchema.pre("save", async function hashPassword(next) {
  if (!this.isModified("password")) return next();
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

// Instance helper used by the auth controller.
userSchema.methods.comparePassword = function comparePassword(plain) {
  return bcrypt.compare(plain, this.password);
};

// Hide sensitive fields when serialising.
userSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.password;
  },
});

export const User = mongoose.model("User", userSchema);
