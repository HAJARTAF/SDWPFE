import mongoose from "mongoose";

const designAssetSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject" },
    name: { type: String, required: true, trim: true },
    kind: { type: String, default: "File" },
    mimeType: { type: String, default: "" },
    version: { type: Number, default: 1 },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    category: {
      type: String,
      enum: ["branding", "social_media", "advertisements", "flyers", "campaign", "general"],
      default: "general",
    },
    tags: [{ type: String }],
    folder: { type: String, default: "" },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    uploadId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCreativeUpload" },
    previewUrl: { type: String, default: "" },
  },
  { timestamps: true }
);

designAssetSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignAsset = mongoose.model("DesignAsset", designAssetSchema);
