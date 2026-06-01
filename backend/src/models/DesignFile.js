import mongoose from "mongoose";

const fileCommentSchema = {
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  content: { type: String, required: true, trim: true, maxlength: 4000 },
  createdAt: { type: Date, default: Date.now },
};

const designFileSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", required: true, index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask", index: true },
    uploaderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    fileUrl: { type: String, required: true },
    fileName: { type: String, required: true, trim: true },
    mimeType: { type: String, default: "" },
    size: { type: Number, default: 0 },
    folder: { type: String, default: "general", trim: true },
    version: { type: Number, default: 1, min: 1 },
    previousVersionId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignFile" },
    approvalStatus: {
      type: String,
      enum: ["none", "pending", "approved", "rejected", "revision_requested"],
      default: "none",
    },
    comments: [fileCommentSchema],
    downloadable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

designFileSchema.index({ workspaceId: 1, projectId: 1, folder: 1 });
designFileSchema.index({ workspaceId: 1, projectId: 1, fileName: 1, version: -1 });

designFileSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignFile = mongoose.model("DesignFile", designFileSchema);
