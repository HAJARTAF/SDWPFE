import mongoose from "mongoose";

const phaseSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    startDate: { type: Date },
    endDate: { type: Date },
    goals: { type: String, default: "" },
    status: { type: String, enum: ["planned", "active", "completed"], default: "planned" },
  },
  { _id: true }
);

const milestoneSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    dueDate: { type: Date },
    type: { type: String, default: "milestone" },
    status: { type: String, enum: ["planned", "in_progress", "done"], default: "planned" },
  },
  { _id: true }
);

const designMarketingPlanSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    title: { type: String, required: true, trim: true },
    status: { type: String, enum: ["draft", "active", "archived"], default: "draft" },
    campaignObjective: { type: String, default: "" },
    targetAudience: { type: String, default: "" },
    marketPositioning: { type: String, default: "" },
    brandingDirection: { type: String, default: "" },
    communicationStrategy: { type: String, default: "" },
    platformsStrategy: { type: String, default: "" },
    advertisingStrategy: { type: String, default: "" },
    contentStrategy: { type: String, default: "" },
    launchPhases: [phaseSchema],
    budgetPlanning: { type: String, default: "" },
    plannedBudget: { type: Number, default: 0 },
    kpiGoals: { type: String, default: "" },
    deadline: { type: Date },
    notes: { type: String, default: "" },
    linkedCampaignIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" }],
    assignedDepartments: [{ type: String }],
    attachments: [{ name: String, url: String }],
    milestones: [milestoneSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designMarketingPlanSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignMarketingPlan = mongoose.model("DesignMarketingPlan", designMarketingPlanSchema);
