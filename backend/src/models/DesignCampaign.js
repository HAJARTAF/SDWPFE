import mongoose from "mongoose";

const designCampaignSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject" },
    linkedProjectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    name: { type: String, required: true, trim: true },
    campaignName: { type: String, trim: true },
    objective: { type: String, default: "" },
    audience: { type: String, default: "" },
    contentStrategy: { type: String, default: "" },
    spending: { type: Number, default: 0 },
    analytics: {
      impressions: { type: Number, default: 0 },
      clicks: { type: Number, default: 0 },
      conversions: { type: Number, default: 0 },
      engagementRate: { type: Number, default: 0 },
    },
    description: { type: String, default: "" },
    campaignType: {
      type: String,
      enum: [
        "social_media",
        "flyer",
        "branding",
        "product_launch",
        "influencer",
        "event_promotion",
        "advertisement",
        "partnership",
      ],
      default: "social_media",
    },
    status: { type: String, enum: ["draft", "active", "paused", "completed"], default: "active" },
    objectives: { type: String, default: "" },
    targetAudience: { type: String, default: "" },
    strategyNotes: { type: String, default: "" },
    platforms: [{ type: String }],
    launchDate: { type: Date },
    deadline: { type: Date },
    assignedTeamRoles: [{ type: String }],
    estimatedRoi: { type: Number, default: 0 },
    attachments: [{ name: String, url: String }],
    startDate: { type: Date },
    endDate: { type: Date },
    goal: { type: String, default: "" },
    /** Total strategic campaign budget — set by Marketing Manager only. */
    budget: { type: Number, default: 0 },
    /** Operational budget allocated to Social Media department. */
    socialMediaAllocated: { type: Number, default: 0 },
    /** Sum of completed operational spend (auto-synced from spending records). */
    socialMediaSpent: { type: Number, default: 0 },
    /** Reserved/planned spend (platform allocations + scheduled post budgets). */
    socialMediaReserved: { type: Number, default: 0 },
    allocatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    allocatedAt: { type: Date },
    /** Legacy aggregate; prefer socialMediaSpent for SM operations. */
    spent: { type: Number, default: 0 },
    roi: { type: Number, default: 0 },
    kpi: { type: String, default: "" },
    targetReach: { type: Number, default: 0 },
    postsPlanned: { type: Number, default: 0 },
    postsPublished: { type: Number, default: 0 },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designCampaignSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignCampaign = mongoose.model("DesignCampaign", designCampaignSchema);
