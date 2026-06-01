import mongoose from "mongoose";

const breakdownSchema = new mongoose.Schema(
  {
    category: { type: String, enum: ["ads", "influencer", "promotion", "collaboration", "other"], required: true },
    amount: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

/** Per-post operational budget & promotion spend (Social Media Manager). */
const designContentPromotionSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    postId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignContentPost", required: true, unique: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" },
    allocatedBudget: { type: Number, default: 0, min: 0 },
    adSpend: { type: Number, default: 0, min: 0 },
    promotionCost: { type: Number, default: 0, min: 0 },
    collaborationCost: { type: Number, default: 0, min: 0 },
    roiEstimate: { type: Number, default: 0 },
    breakdown: [breakdownSchema],
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designContentPromotionSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignContentPromotion = mongoose.model("DesignContentPromotion", designContentPromotionSchema);
