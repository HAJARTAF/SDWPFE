import mongoose from "mongoose";

const designDeliverableSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", required: true, index: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignClient" },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    kind: { type: String, enum: ["image", "pdf", "video", "figma", "archive", "other"], default: "other" },
    fileUrl: { type: String, default: "" },
    version: { type: Number, default: 1 },
    folder: { type: String, default: "" },
    approvalStatus: {
      type: String,
      enum: ["draft", "pending", "approved", "changes_requested", "rejected"],
      default: "draft",
    },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    dueDate: { type: Date },
  },
  { timestamps: true }
);

designDeliverableSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignDeliverable = mongoose.model("DesignDeliverable", designDeliverableSchema);
