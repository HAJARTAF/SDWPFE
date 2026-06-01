import mongoose from "mongoose";

const productivityFolderSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityProject", required: true, index: true },
    parentFolderId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityFolder", default: null },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

productivityFolderSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityFolder = mongoose.model("ProductivityFolder", productivityFolderSchema);
