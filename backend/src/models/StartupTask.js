import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const commentSchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, maxlength: 4000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const startupTaskSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupProject", required: true, index: true },
    sprintId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupSprint", index: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, default: "", maxlength: 8000 },
    taskType: {
      type: String,
      enum: ["feature", "bugfix", "chore", "spike", "qa", "devops"],
      default: "feature",
    },
    priority: { type: String, enum: ["low", "medium", "high", "critical"], default: "medium" },
    status: {
      type: String,
      enum: ["backlog", "todo", "in_progress", "testing", "done"],
      default: "backlog",
    },
    estimatedHours: { type: Number, min: 0, default: 0 },
    trackedHours: { type: Number, min: 0, default: 0 },
    blockers: [{ type: String, maxlength: 500 }],
    dependencies: [{ type: mongoose.Schema.Types.ObjectId, ref: "StartupTask" }],
    dueDate: { type: Date },
    comments: [commentSchema],
  },
  { timestamps: true }
);

startupTaskSchema.index({ workspaceId: 1, sprintId: 1, status: 1 });
startupTaskSchema.index({ workspaceId: 1, assignedTo: 1, status: 1 });
startupTaskSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupTask = mongoose.model("StartupTask", startupTaskSchema);
