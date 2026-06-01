import mongoose from "mongoose";

const designBrandAssetSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignClient", index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    visibility: { type: String, enum: ["internal", "team", "client"], default: "team" },
    permissions: {
      canView: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canEdit: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ["logo", "font", "color-palette", "template", "guideline", "reference", "other"],
      default: "other",
    },
    fileUrl: { type: String, default: "" },
    metadata: {
      type: Map,
      of: String,
      default: {},
    },
    version: { type: Number, default: 1, min: 1 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const DesignBrandAsset = mongoose.model("DesignBrandAsset", designBrandAssetSchema);
