import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const startupDeploymentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupProject", required: true, index: true },
    environment: { type: String, enum: ["development", "staging", "production"], default: "staging" },
    deploymentVersion: { type: String, required: true, trim: true },
    deploymentStatus: {
      type: String,
      enum: ["pending", "in_progress", "success", "failed", "rolled_back"],
      default: "pending",
    },
    deployedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    deploymentDate: { type: Date, default: Date.now },
    logs: { type: String, default: "", maxlength: 50000 },
    rollbackAvailable: { type: Boolean, default: false },
  },
  { timestamps: true }
);

startupDeploymentSchema.index({ workspaceId: 1, projectId: 1, deploymentDate: -1 });
startupDeploymentSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupDeployment = mongoose.model("StartupDeployment", startupDeploymentSchema);
