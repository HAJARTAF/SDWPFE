import mongoose from "mongoose";

const designBudgetRequestSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign", required: true, index: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    requestedAmount: { type: Number, required: true, min: 0 },
    approvedAmount: { type: Number, default: 0 },
    reason: { type: String, required: true },
    urgency: { type: String, enum: ["low", "medium", "high", "critical"], default: "medium" },
    expectedOutcome: { type: String, default: "" },
    status: { type: String, enum: ["pending", "approved", "rejected", "modified"], default: "pending" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewNote: { type: String, default: "" },
  },
  { timestamps: true }
);

designBudgetRequestSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignBudgetRequest = mongoose.model("DesignBudgetRequest", designBudgetRequestSchema);
