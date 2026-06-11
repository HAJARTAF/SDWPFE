import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const milestoneSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    targetDate: { type: Date },
    status: { type: String, enum: ["planned", "in_progress", "done", "blocked"], default: "planned" },
    progress: { type: Number, min: 0, max: 100, default: 0 },
  },
  { _id: true }
);

const startupProjectSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", maxlength: 8000 },
    category: {
      type: String,
      enum: ["product", "feature", "platform", "infrastructure", "growth", "other"],
      default: "product",
    },
    projectType: {
      type: String,
      enum: [
        "development",
        "mobile_app",
        "web_application",
        "ai_project",
        "research",
        "internal",
        "maintenance",
      ],
      default: "development",
    },
    productType: {
      type: String,
      enum: ["saas", "mobile", "api", "ai", "marketplace", "agency", "other"],
      default: "saas",
    },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupTeam", index: true },
    clientUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    clientName: { type: String, default: "", trim: true, maxlength: 200 },
    tags: [{ type: String, trim: true, maxlength: 80 }],
    deadline: { type: Date },
    status: {
      type: String,
      enum: ["planning", "active", "paused", "released", "archived"],
      default: "planning",
    },
    priority: { type: String, enum: ["low", "medium", "high", "critical"], default: "medium" },
    roadmapStage: {
      type: String,
      enum: ["discovery", "mvp", "beta", "ga", "scale"],
      default: "discovery",
    },
    completionPercentage: { type: Number, min: 0, max: 100, default: 0 },
    founderId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    assignedProductManager: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    assignedDevelopers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    linkedSprints: [{ type: mongoose.Schema.Types.ObjectId, ref: "StartupSprint" }],
    linkedTasks: [{ type: mongoose.Schema.Types.ObjectId, ref: "StartupTask" }],
    milestones: [milestoneSchema],
    releaseVersion: { type: String, trim: true, default: "" },
    repositoryLinks: [{ label: String, url: String }],
    deploymentLinks: [{ label: String, url: String }],
    estimatedBudget: { type: Number, min: 0, default: 0 },
    actualCost: { type: Number, min: 0, default: 0 },
    startDate: { type: Date },
    releaseDate: { type: Date },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

startupProjectSchema.index({ workspaceId: 1, archived: 1 });
startupProjectSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupProject = mongoose.model("StartupProject", startupProjectSchema);
