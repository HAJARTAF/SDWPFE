import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const startupActivityLogSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupProject", index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: {
      type: String,
      enum: [
        "project_created",
        "project_updated",
        "sprint_created",
        "sprint_updated",
        "task_created",
        "task_updated",
        "task_completed",
        "bug_reported",
        "bug_fixed",
        "deployment",
        "roadmap_changed",
        "kpi_recorded",
        "meeting_created",
        "document_added",
        "report_generated",
      ],
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

startupActivityLogSchema.index({ workspaceId: 1, createdAt: -1 });
startupActivityLogSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupActivityLog = mongoose.model("StartupActivityLog", startupActivityLogSchema);
