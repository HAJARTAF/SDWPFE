import mongoose from "mongoose";

const fileSchema = {
  name: { type: String, default: "" },
  url: { type: String, default: "" },
  mimeType: { type: String, default: "" },
  version: { type: Number, default: 1 },
};

const historySchema = {
  action: { type: String, required: true },
  by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  at: { type: Date, default: Date.now },
  note: { type: String, default: "" },
  fromStatus: { type: String, default: "" },
  toStatus: { type: String, default: "" },
};

const designApprovalSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    entityType: {
      type: String,
      enum: ["project", "task", "file", "deliverable", "campaign", "upload", "revision", "post"],
    },
    entityId: { type: mongoose.Schema.Types.ObjectId, index: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    approvalType: {
      type: String,
      enum: ["internal", "client", "marketing", "final", "revision"],
      default: "internal",
    },
    reviewComment: { type: String, default: "" },
    revisionRequested: { type: Boolean, default: false },
    submissionId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignSubmission" },
    subjectType: {
      type: String,
      enum: [
        "upload",
        "revision",
        "deliverable",
        "post",
        "campaign",
        "marketing",
        "designer_approval",
        "milestone",
        "task",
      ],
      required: true,
    },
    subjectId: { type: String, default: "" },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    status: {
      type: String,
      enum: [
        "submitted",
        "under_review",
        "changes_requested",
        "revised",
        "approved",
        "rejected",
        "client_review",
        "published",
      ],
      default: "under_review",
      index: true,
    },
    revisionNumber: { type: Number, default: 1 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    creatorRole: { type: String, default: "" },
    reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    files: [fileSchema],
    rejectionReason: { type: String, default: "" },
    revisionInstructions: { type: String, default: "" },
    revisionDueDate: { type: Date },
    checklist: [{ label: String, done: { type: Boolean, default: false } }],
    clientVisible: { type: Boolean, default: false },
    sentToClientAt: { type: Date },
    clientStatus: {
      type: String,
      enum: ["none", "pending", "approved", "changes_requested", "rejected"],
      default: "none",
    },
    clientFeedback: { type: String, default: "" },
    approvalHistory: [historySchema],
    reviewedAt: { type: Date },
    publishedAt: { type: Date },
    dueDate: { type: Date },
    legacySource: { type: String, default: "" },
  },
  { timestamps: true }
);

designApprovalSchema.index({ workspaceId: 1, status: 1, updatedAt: -1 });
designApprovalSchema.index({ workspaceId: 1, createdBy: 1 });

designApprovalSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignApproval = mongoose.model("DesignApproval", designApprovalSchema);
