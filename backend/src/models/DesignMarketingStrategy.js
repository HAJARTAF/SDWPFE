import mongoose from "mongoose";

const milestoneSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    dueDate: { type: Date },
    status: { type: String, enum: ["planned", "in_progress", "done"], default: "planned" },
  },
  { _id: true }
);

const designMarketingStrategySchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign", required: true, unique: true },
    communicationStrategy: { type: String, default: "" },
    audienceTargeting: { type: String, default: "" },
    launchStrategy: { type: String, default: "" },
    contentDirection: { type: String, default: "" },
    promotionStrategy: { type: String, default: "" },
    phases: [{ name: String, startDate: Date, endDate: Date, goals: String }],
    milestones: [milestoneSchema],
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designMarketingStrategySchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignMarketingStrategy = mongoose.model("DesignMarketingStrategy", designMarketingStrategySchema);
