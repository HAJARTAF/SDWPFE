import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const startupBugSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupProject", required: true, index: true },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    severity: { type: String, enum: ["low", "medium", "high", "critical"], default: "medium" },
    environment: { type: String, enum: ["development", "staging", "production"], default: "development" },
    reproductionSteps: { type: String, default: "", maxlength: 8000 },
    screenshots: [{ name: String, url: String }],
    status: {
      type: String,
      enum: ["open", "triaged", "in_progress", "fixed", "closed", "wont_fix"],
      default: "open",
    },
    fixedAt: { type: Date },
  },
  { timestamps: true }
);

startupBugSchema.index({ workspaceId: 1, projectId: 1, status: 1 });
startupBugSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupBug = mongoose.model("StartupBug", startupBugSchema);
