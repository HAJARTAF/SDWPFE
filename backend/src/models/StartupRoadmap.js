import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const startupRoadmapSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupProject", required: true, index: true },
    milestone: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", maxlength: 4000 },
    targetDate: { type: Date },
    status: {
      type: String,
      enum: ["planned", "in_progress", "done", "delayed", "blocked"],
      default: "planned",
    },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    approvedByFounder: { type: Boolean, default: false },
  },
  { timestamps: true }
);

startupRoadmapSchema.index({ workspaceId: 1, projectId: 1, targetDate: 1 });
startupRoadmapSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupRoadmap = mongoose.model("StartupRoadmap", startupRoadmapSchema);
