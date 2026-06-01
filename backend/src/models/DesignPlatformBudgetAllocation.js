import mongoose from "mongoose";

/** Operational budget slice per platform/channel (Social Media Manager). */
const designPlatformBudgetAllocationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign", required: true, index: true },
    platformKey: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    allocatedAmount: { type: Number, default: 0, min: 0 },
    spentAmount: { type: Number, default: 0, min: 0 },
    estimatedPerformance: { type: String, default: "" },
    status: { type: String, enum: ["planned", "active", "paused", "completed"], default: "planned" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designPlatformBudgetAllocationSchema.index({ campaignId: 1, platformKey: 1 });

designPlatformBudgetAllocationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignPlatformBudgetAllocation = mongoose.model(
  "DesignPlatformBudgetAllocation",
  designPlatformBudgetAllocationSchema
);
