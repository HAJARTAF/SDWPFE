import mongoose from "mongoose";

const fileSchema = {
  name: { type: String, default: "" },
  url: { type: String, default: "" },
  mimeType: { type: String, default: "" },
  version: { type: Number, default: 1 },
};

const designSubmissionSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    approvalId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignApproval" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    creatorRole: { type: String, default: "" },
    submissionType: {
      type: String,
      enum: [
        "design",
        "social",
        "marketing",
        "project",
        "deliverable",
        "revision",
        "upload",
        "post",
        "campaign",
        "milestone",
      ],
      default: "design",
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    notes: { type: String, default: "" },
    files: [fileSchema],
    revisionNumber: { type: Number, default: 1 },
    linkedIds: {
      uploadId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCreativeUpload" },
      revisionId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignRevision" },
      deliverableId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignDeliverable" },
      postId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignContentPost" },
      campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" },
    },
    status: {
      type: String,
      enum: ["submitted", "under_review", "changes_requested", "revised", "approved", "rejected", "client_review", "published"],
      default: "submitted",
    },
  },
  { timestamps: true }
);

designSubmissionSchema.index({ workspaceId: 1, createdAt: -1 });

designSubmissionSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignSubmission = mongoose.model("DesignSubmission", designSubmissionSchema);
