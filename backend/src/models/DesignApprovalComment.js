import mongoose from "mongoose";

const designApprovalCommentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    approvalId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignApproval", required: true, index: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignApprovalComment" },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true },
    visibility: { type: String, enum: ["internal", "team", "client"], default: "team" },
    taggedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

designApprovalCommentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignApprovalComment = mongoose.model(
  "DesignApprovalComment",
  designApprovalCommentSchema
);
