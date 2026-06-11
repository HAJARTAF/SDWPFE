import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const burndownPointSchema = new mongoose.Schema(
  {
    date: { type: Date, required: true },
    remainingPoints: { type: Number, default: 0 },
    completedPoints: { type: Number, default: 0 },
  },
  { _id: false }
);

const startupSprintSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupProject", required: true, index: true },
    sprintName: { type: String, required: true, trim: true, maxlength: 120 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    sprintGoal: { type: String, default: "", maxlength: 2000 },
    sprintStatus: {
      type: String,
      enum: ["planned", "active", "completed", "cancelled"],
      default: "planned",
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    tasks: [{ type: mongoose.Schema.Types.ObjectId, ref: "StartupTask" }],
    velocity: { type: Number, min: 0, default: 0 },
    burndownData: [burndownPointSchema],
  },
  { timestamps: true }
);

startupSprintSchema.index({ workspaceId: 1, projectId: 1, sprintStatus: 1 });
startupSprintSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupSprint = mongoose.model("StartupSprint", startupSprintSchema);
