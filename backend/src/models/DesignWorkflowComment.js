import mongoose from "mongoose";

const designWorkflowCommentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    entryId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignWorkflowEntry", required: true, index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignWorkflowComment" },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true },
    taggedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    status: { type: String, enum: ["open", "addressed", "resolved"], default: "open" },
  },
  { timestamps: true }
);

designWorkflowCommentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignWorkflowComment = mongoose.model(
  "DesignWorkflowComment",
  designWorkflowCommentSchema
);
