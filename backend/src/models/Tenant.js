import mongoose from "mongoose";
import { SECTORS } from "../utils/roles.js";

/**
 * Tenant = one company / workspace.
 * Every other domain entity (User, Task, Document, ...) carries a `tenantId`
 * pointing at this collection. That's the foundation of multi-tenancy.
 */
const tenantSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      required: [true, "companyName is required"],
      trim: true,
      maxlength: 120,
    },
    sector: {
      type: String,
      required: [true, "sector is required"],
      enum: {
        values: SECTORS,
        message: `sector must be one of: ${SECTORS.join(", ")}`,
      },
    },
    plan: {
      type: String,
      enum: ["free", "pro", "enterprise"],
      default: "free",
    },
    // Optional convenience: who created the tenant.
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

// JSON serialisation: expose `id`, hide `_id` / `__v`.
tenantSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const Tenant = mongoose.model("Tenant", tenantSchema);
