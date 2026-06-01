import mongoose from "mongoose";

/** Strategic budget allocation per department (Marketing Manager only). */
const designCampaignDepartmentBudgetSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign", required: true, index: true },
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
      required: true,
    },
    label: { type: String, required: true },
    allocatedAmount: { type: Number, default: 0, min: 0 },
    spentAmount: { type: Number, default: 0, min: 0 },
    /** synced = from DesignSpendingRecord; manual = set by Marketing Manager */
    spentTracking: { type: String, enum: ["synced", "manual"], default: "synced" },
    notes: { type: String, default: "" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designCampaignDepartmentBudgetSchema.index({ campaignId: 1, departmentKey: 1 }, { unique: true });

designCampaignDepartmentBudgetSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignCampaignDepartmentBudget = mongoose.model(
  "DesignCampaignDepartmentBudget",
  designCampaignDepartmentBudgetSchema
);
