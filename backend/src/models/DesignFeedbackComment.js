import mongoose from "mongoose";

const designFeedbackCommentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    revisionId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignRevision" },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    uploadId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCreativeUpload" },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true },
    highlightNote: { type: String, default: "" },
    changeRequest: { type: String, default: "" },
    attachments: [{ name: String, url: String, mimeType: String }],
    approvalStatus: {
      type: String,
      enum: ["comment", "needs_revision", "minor_changes", "approved", "rejected", "final_approved"],
      default: "comment",
    },
  },
  { timestamps: true }
);

designFeedbackCommentSchema.index({ revisionId: 1, createdAt: 1 });

designFeedbackCommentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignFeedbackComment = mongoose.model("DesignFeedbackComment", designFeedbackCommentSchema);
