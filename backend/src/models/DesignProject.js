import mongoose from "mongoose";

const designProjectSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    /** Alias for name in foundation API */
    title: { type: String, trim: true, maxlength: 120 },
    projectCode: { type: String, trim: true, default: "" },
    slug: { type: String, trim: true, default: "", index: true },
    description: { type: String, default: "" },
    objectives: { type: String, default: "" },
    milestones: [
      {
        title: { type: String, required: true, trim: true },
        dueDate: { type: Date },
        completed: { type: Boolean, default: false },
        order: { type: Number, default: 0 },
      },
    ],
    category: {
      type: String,
      enum: ["branding", "campaign", "social", "web", "print", "video", "other"],
      default: "other",
    },
    projectType: {
      type: String,
      enum: [
        "branding",
        "social_media",
        "marketing_campaign",
        "uiux",
        "video",
        "web_design",
        "full_agency",
      ],
      default: "full_agency",
    },
    priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
    clientName: { type: String, trim: true, default: "" },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignClient" },
    status: {
      type: String,
      enum: ["planning", "active", "review", "completed", "archived"],
      default: "planning",
    },
    startDate: { type: Date },
    dueDate: { type: Date },
    deadline: { type: Date },
    estimatedHours: { type: Number, min: 0, default: 0 },
    completionPercentage: { type: Number, min: 0, max: 100, default: 0 },
    estimatedDelivery: { type: Date },
    campaignLaunchDate: { type: Date },
    budget: { type: Number, default: 0 },
    estimatedBudget: { type: Number, default: 0 },
    approvedBudget: { type: Number, default: 0 },
    currency: { type: String, default: "USD" },
    billingType: { type: String, enum: ["fixed", "monthly", "milestone"], default: "fixed" },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    attachments: [{ name: String, url: String, mimeType: String, size: Number }],
    linkedCampaignIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" }],
    linkedTaskIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" }],
    activityTimeline: [
      {
        action: String,
        actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        at: { type: Date, default: Date.now },
        summary: String,
      },
    ],
    visibility: {
      type: String,
      enum: ["internal", "team", "client"],
      default: "team",
    },
    color: { type: String, default: "oklch(0.65 0.22 320)" },
    memberIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    assignedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    clientUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    teamLeaderId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    creativeManagerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    projectManagerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    marketingManagerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    socialMediaManagerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    graphicDesignerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    designerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    copywriterIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    editorIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    clientContactIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    approvalRequired: { type: Boolean, default: true },
    revisionLimit: { type: Number, default: 3 },
    internalVisibility: { type: Boolean, default: true },
    clientVisibility: { type: Boolean, default: true },
    autoNotifications: { type: Boolean, default: true },
    permissions: {
      canView: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canEdit: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canApprove: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    },
    brandAssets: [{ name: String, url: String }],
    referenceLinks: [{ name: String, url: String }],
    moodboardUrls: [{ type: String }],
    documentUrls: [{ name: String, url: String }],
    tags: [{ type: String, trim: true }],
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", default: null },
    archived: { type: Boolean, default: false },
    archivedAt: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designProjectSchema.index({ workspaceId: 1, archived: 1 });
designProjectSchema.index({ workspaceId: 1, projectCode: 1 }, { unique: true, sparse: true });

designProjectSchema.pre("save", function syncTitleAndProgress(next) {
  if (!this.title?.trim()) this.title = this.name;
  if (this.completionPercentage == null || this.completionPercentage === 0) {
    this.completionPercentage = this.progress ?? 0;
  }
  if (!this.deadline && this.dueDate) this.deadline = this.dueDate;
  if (this.designerIds?.length && !this.graphicDesignerIds?.length) {
    this.graphicDesignerIds = this.designerIds;
  } else if (this.graphicDesignerIds?.length && !this.designerIds?.length) {
    this.designerIds = this.graphicDesignerIds;
  }
  if (!this.teamLeaderId && this.projectManagerId) this.teamLeaderId = this.projectManagerId;
  if (!this.creativeManagerIds?.length && this.graphicDesignerIds?.length) {
    this.creativeManagerIds = this.graphicDesignerIds;
  }
  if (!this.assignedUsers?.length) {
    const merged = [
      this.teamLeaderId,
      this.marketingManagerId,
      ...(this.creativeManagerIds ?? []),
      ...(this.memberIds ?? []),
      ...(this.clientUserIds ?? []),
    ].filter(Boolean);
    this.assignedUsers = [...new Set(merged.map((v) => String(v)))];
  }
  next();
});
designProjectSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignProject = mongoose.model("DesignProject", designProjectSchema);
