import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    name: { type: String, default: "" },
    url: { type: String, default: "" },
    mimeType: { type: String, default: "" },
  },
  { _id: false }
);

const POST_TYPES = [
  "instagram_post",
  "reel",
  "story",
  "tiktok",
  "facebook_post",
  "linkedin_post",
  "youtube_short",
  "carousel",
  "ad_campaign",
  "post",
  "video",
];

const WORKFLOW_STATUSES = [
  "draft",
  "waiting_for_design",
  "in_review",
  "approved",
  "scheduled",
  "published",
  "cancelled",
];

const designContentPostSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject" },
    title: { type: String, required: true, trim: true },
    caption: { type: String, default: "" },
    platform: { type: String, default: "Instagram" },
    contentType: { type: String, enum: POST_TYPES, default: "instagram_post" },
    scheduledAt: { type: Date, required: true },
    /** Full content workflow status (color-coded in calendar). */
    workflowStatus: { type: String, enum: WORKFLOW_STATUSES, default: "draft" },
    /** Legacy publish flag — kept in sync with workflowStatus when possible. */
    status: { type: String, enum: ["draft", "scheduled", "published", "cancelled"], default: "draft" },
    approvalStatus: { type: String, enum: ["pending", "approved", "changes_requested"], default: "pending" },
    priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
    hashtags: [{ type: String }],
    engagement: { type: Number, default: 0 },
    impressions: { type: Number, default: 0 },
    reach: { type: Number, default: 0 },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" },
    assignedDesignerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    creativeRequestId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCreativeRequest" },
    adBudget: { type: Number, default: 0 },
    attachments: [attachmentSchema],
    duplicateOf: { type: mongoose.Schema.Types.ObjectId, ref: "DesignContentPost" },
    notes: { type: String, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designContentPostSchema.index({ workspaceId: 1, scheduledAt: 1 });
designContentPostSchema.index({ workspaceId: 1, workflowStatus: 1 });

designContentPostSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignContentPost = mongoose.model("DesignContentPost", designContentPostSchema);
