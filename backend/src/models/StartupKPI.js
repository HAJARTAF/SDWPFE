import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const startupKpiSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupProject", index: true },
    metricName: { type: String, required: true, trim: true, maxlength: 120 },
    metricValue: { type: Number, required: true },
    metricType: {
      type: String,
      enum: [
        "mrr",
        "arr",
        "active_users",
        "retention",
        "churn",
        "uptime",
        "releases",
        "sprint_velocity",
        "runway",
        "expense",
        "investment",
        "custom",
      ],
      default: "custom",
    },
    comparisonData: { type: mongoose.Schema.Types.Mixed, default: {} },
    generatedAt: { type: Date, default: Date.now },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

startupKpiSchema.index({ workspaceId: 1, metricType: 1, generatedAt: -1 });
startupKpiSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupKPI = mongoose.model("StartupKPI", startupKpiSchema);
