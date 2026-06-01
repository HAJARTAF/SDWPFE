import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrNotificationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, default: "" },
    linkKind: { type: String, default: "" },
    linkId: { type: String, default: "" },
    readAt: { type: Date },
  },
  { timestamps: true },
);

hrNotificationSchema.index({ workspaceId: 1, userId: 1, readAt: 1 });
hrNotificationSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrNotification = mongoose.model("HrNotification", hrNotificationSchema);
