import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrAuditEventSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },

    action: { type: String, required: true, trim: true, maxlength: 64, index: true },
    entityKind: { type: String, required: true, trim: true, maxlength: 64, index: true },
    entityId: { type: String, trim: true, maxlength: 64, index: true },

    before: { type: mongoose.Schema.Types.Mixed },
    after: { type: mongoose.Schema.Types.Mixed },
    meta: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true },
);

hrAuditEventSchema.index({ workspaceId: 1, createdAt: -1 });
hrAuditEventSchema.index({ workspaceId: 1, entityKind: 1, entityId: 1, createdAt: -1 });
hrAuditEventSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrAuditEvent = mongoose.model("HrAuditEvent", hrAuditEventSchema);

