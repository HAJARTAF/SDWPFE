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
        "sprint_created",
        "sprint_completed",
        "bug_reported",
        "bug_assigned",
        "bug_fixed",
        "deployment_failed",
        "deployment_success",
        "roadmap_changed",
        "task_completed",
        "task_status_changed",
        "task_comment",
        "investor_report",
        "task_assigned",
        "meeting_scheduled",
        "meeting_created",
        "kpi_updated",
        "kpi_recorded",
        "project_created",
        "project_updated",
        "project_assigned",
        "document_added",
        "report_generated",
        "general",
      ],
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    linkKind: { type: String, default: "" },
    linkId: { type: String, default: "" },
    linkProjectId: { type: String, default: "" },
    readAt: { type: Date },
  },
  { timestamps: true }
);

startupNotificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
startupNotificationSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupNotification = mongoose.model("StartupNotification", startupNotificationSchema);
