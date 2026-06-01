import mongoose from "mongoose";

const designMarketingResourceSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" },
    name: { type: String, required: true, trim: true },
    kind: {
      type: String,
      enum: ["brand_guide", "media_kit", "strategy_doc", "campaign_asset", "template", "other"],
      default: "other",
    },
    description: { type: String, default: "" },
    fileUrl: { type: String, default: "" },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designMarketingResourceSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignMarketingResource = mongoose.model("DesignMarketingResource", designMarketingResourceSchema);
