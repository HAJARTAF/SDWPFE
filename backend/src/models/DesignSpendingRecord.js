import mongoose from "mongoose";

const designSpendingRecordSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign", required: true, index: true },
    postId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignContentPost" },
    platformAllocationId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignPlatformBudgetAllocation" },
    promotionId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignContentPromotion" },
    amount: { type: Number, required: true, min: 0 },
    departmentKey: {
      type: String,
      enum: [
        "social_media",
        "flyers_print",
        "ads",
        "influencers",
        "design_creative",
        "branding_assets",
        "partnerships",
        "emergency_reserve",
      ],
      default: "social_media",
    },
    category: { type: String, enum: ["ads", "influencer", "promotion", "collaboration", "platform", "print", "other"], default: "ads" },
    status: { type: String, enum: ["scheduled", "pending_approval", "completed"], default: "completed" },
    description: { type: String, default: "" },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designSpendingRecordSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignSpendingRecord = mongoose.model("DesignSpendingRecord", designSpendingRecordSchema);
