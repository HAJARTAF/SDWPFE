import mongoose from "mongoose";

const attachmentSchema = {
  name: { type: String, default: "" },
  url: { type: String, default: "" },
  mimeType: { type: String, default: "" },
};

const designCommentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask", index: true },
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignFile", index: true },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true, trim: true, maxlength: 8000 },
    mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    attachments: [attachmentSchema],
    edited: { type: Boolean, default: false },
    editedAt: { type: Date },
  },
  { timestamps: true }
);

designCommentSchema.index({ workspaceId: 1, projectId: 1, createdAt: -1 });
designCommentSchema.index({ workspaceId: 1, taskId: 1, createdAt: -1 });

designCommentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignComment = mongoose.model("DesignComment", designCommentSchema);
