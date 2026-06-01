import mongoose from "mongoose";

const designMarketingApprovalSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" },
    subjectType: {
      type: String,
      enum: ["launch", "creative", "budget", "strategy", "report", "general"],
      default: "general",
    },
    subjectId: { type: String, default: "" },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    status: { type: String, enum: ["pending", "approved", "rejected", "changes_requested"], default: "pending" },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewNote: { type: String, default: "" },
  },
  { timestamps: true }
);

designMarketingApprovalSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignMarketingApproval = mongoose.model("DesignMarketingApproval", designMarketingApprovalSchema);
