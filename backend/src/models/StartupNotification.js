import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const startupNotificationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: {
      type: String,
      enum: [
        "sprint_assigned",
        "bug_reported",
        "deployment_failed",
        "deployment_success",
        "roadmap_changed",
        "task_completed",
        "investor_report",
        "task_assigned",
        "meeting_scheduled",
        "kpi_updated",
        "general",
      ],
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    linkKind: { type: String, default: "" },
    linkId: { type: String, default: "" },
    readAt: { type: Date },
  },
  { timestamps: true }
);

startupNotificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
startupNotificationSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupNotification = mongoose.model("StartupNotification", startupNotificationSchema);
