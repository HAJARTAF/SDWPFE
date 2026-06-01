import mongoose from "mongoose";

const productivityDocumentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityProject", default: null },
    folderId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityFolder", default: null },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    kind: { type: String, trim: true, default: "File" },
    mimeType: { type: String, trim: true },
    sizeBytes: { type: Number, default: 0 },
    url: { type: String, trim: true },
    currentVersion: { type: Number, default: 1 },
    approvalStatus: {
      type: String,
      enum: ["none", "pending", "approved", "rejected", "revision_requested"],
      default: "none",
    },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

productivityDocumentSchema.index({ workspaceId: 1, createdAt: -1 });

productivityDocumentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityDocument = mongoose.model("ProductivityDocument", productivityDocumentSchema);
