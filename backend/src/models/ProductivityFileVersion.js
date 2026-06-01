import mongoose from "mongoose";

const productivityFileVersionSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductivityDocument",
      required: true,
      index: true,
    },
    version: { type: Number, required: true, min: 1 },
    name: { type: String, trim: true },
    mimeType: { type: String, trim: true },
    sizeBytes: { type: Number, default: 0 },
    url: { type: String, required: true, trim: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    approvalStatus: {
      type: String,
      enum: ["none", "pending", "approved", "rejected", "revision_requested"],
      default: "none",
    },
  },
  { timestamps: true },
);

productivityFileVersionSchema.index({ documentId: 1, version: -1 });

productivityFileVersionSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityFileVersion = mongoose.model(
  "ProductivityFileVersion",
  productivityFileVersionSchema,
);
