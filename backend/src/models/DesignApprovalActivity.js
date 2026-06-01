import mongoose from "mongoose";

const designApprovalActivitySchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    approvalId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignApproval", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject" },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: {
      type: String,
      enum: [
        "submitted",
        "comment",
        "approved",
        "rejected",
        "revision_requested",
        "client_sent",
        "client_feedback",
        "published",
        "status_change",
      ],
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

designApprovalActivitySchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignApprovalActivity = mongoose.model(
  "DesignApprovalActivity",
  designApprovalActivitySchema
);
