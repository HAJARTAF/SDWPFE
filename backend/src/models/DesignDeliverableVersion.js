import mongoose from "mongoose";

const designDeliverableVersionSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    deliverableId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignDeliverable", index: true },
    approvalId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignApproval" },
    version: { type: Number, required: true },
    title: { type: String, default: "" },
    fileUrl: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    changeNote: { type: String, default: "" },
  },
  { timestamps: true }
);

designDeliverableVersionSchema.index({ deliverableId: 1, version: 1 });

designDeliverableVersionSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignDeliverableVersion = mongoose.model(
  "DesignDeliverableVersion",
  designDeliverableVersionSchema
);
