import mongoose from "mongoose";

const designTaskSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", required: true, index: true },
    listId: { type: mongoose.Schema.Types.ObjectId, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "" },
    status: {
      type: String,
      enum: ["todo", "in_progress", "blocked", "review", "done"],
      default: "todo",
    },
    taskType: {
      type: String,
      enum: ["design", "social", "marketing", "general"],
      default: "general",
    },
    priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
    dueDate: { type: Date },
    assigneeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    assignedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    roleType: {
      type: String,
      enum: ["project_manager", "marketing_manager", "graphic_designer", "client", "general"],
      default: "general",
    },
    startDate: { type: Date },
    reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    estimatedHours: { type: Number, default: 0 },
    trackedHours: { type: Number, min: 0, default: 0 },
    revisionCount: { type: Number, min: 0, default: 0 },
    dependencies: [{ type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" }],
    completedAt: { type: Date },
    progressPercent: { type: Number, min: 0, max: 100, default: 0 },
    checklist: [
      {
        text: { type: String, required: true },
        done: { type: Boolean, default: false },
      },
    ],
    labels: [{ type: String }],
    order: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    /** Creative workflow (Graphic Designer dashboard) */
    workflowStatus: {
      type: String,
      enum: [
        "pending",
        "in_progress",
        "waiting_feedback",
        "revision_required",
        "approved",
        "completed",
        "blocked",
      ],
      default: "pending",
    },
    taskCategory: {
      type: String,
      enum: [
        "instagram_post", "reel_cover", "story", "flyer", "branding", "ad_banner",
        "logo", "event_visual", "mockup", "general",
      ],
      default: "general",
    },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" },
    platform: { type: String, default: "" },
    dimensions: { type: String, default: "" },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    source: { type: String, enum: ["social_media", "marketing", "project_manager", "client", "internal"], default: "internal" },
    references: [{ type: String }],
    attachments: [{ name: String, url: String, mimeType: String }],
    notes: { type: String, default: "" },
    internalNotes: { type: String, default: "" },
    approvalStatus: {
      type: String,
      enum: ["none", "pending", "approved", "rejected", "revision_requested"],
      default: "none",
    },
    visibility: {
      type: String,
      enum: ["internal", "team", "client"],
      default: "team",
    },
    permissions: {
      canView: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canEdit: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canComment: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canApprove: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    },
    creativeRequestId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCreativeRequest" },
  },
  { timestamps: true }
);

designTaskSchema.pre("save", function syncAssignedUsers(next) {
  if (!this.assignedUsers?.length) {
    const merged = [this.assignedTo, ...(this.assigneeIds ?? [])].filter(Boolean);
    this.assignedUsers = [...new Set(merged.map((v) => String(v)))];
  }
  next();
});

designTaskSchema.index({ projectId: 1, listId: 1, order: 1 });
designTaskSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignTask = mongoose.model("DesignTask", designTaskSchema);
