import mongoose from "mongoose";

const designAnalyticsSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign", index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    visibility: { type: String, enum: ["internal", "team", "client"], default: "team" },
    permissions: {
      canView: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canEdit: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    },
    date: { type: Date, required: true, index: true },
    metrics: {
      engagement: { type: Number, default: 0 },
      reach: { type: Number, default: 0 },
      conversions: { type: Number, default: 0 },
      roi: { type: Number, default: 0 },
      growthRate: { type: Number, default: 0 },
    },
    source: { type: String, default: "manual" },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

export const DesignAnalytics = mongoose.model("DesignAnalytics", designAnalyticsSchema);
