import mongoose from "mongoose";

const designDesignerApprovalSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject" },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    uploadId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCreativeUpload" },
    revisionId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignRevision" },
    title: { type: String, required: true, trim: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    reviewerRole: {
      type: String,
      enum: ["social_media", "marketing", "project_manager", "client"],
      default: "social_media",
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "revision_needed"],
      default: "pending",
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

designDesignerApprovalSchema.index({ workspaceId: 1, submittedBy: 1, status: 1 });

designDesignerApprovalSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignDesignerApproval = mongoose.model("DesignDesignerApproval", designDesignerApprovalSchema);
