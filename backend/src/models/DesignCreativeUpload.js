import mongoose from "mongoose";

const versionSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    label: { type: String, default: "V1" },
    fileName: { type: String, default: "" },
    fileUrl: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    fileSize: { type: Number, default: 0 },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const designCreativeUploadSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject" },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    revisionId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignRevision" },
    title: { type: String, required: true, trim: true },
    fileName: { type: String, default: "" },
    fileUrl: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    fileSize: { type: Number, default: 0 },
    category: {
      type: String,
      enum: ["branding", "social_media", "advertisements", "flyers", "campaign", "general"],
      default: "general",
    },
    tags: [{ type: String }],
    versions: [versionSchema],
    currentVersion: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ["draft", "submitted", "in_review", "approved", "rejected"],
      default: "draft",
    },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designCreativeUploadSchema.index({ workspaceId: 1, taskId: 1 });
designCreativeUploadSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignCreativeUpload = mongoose.model("DesignCreativeUpload", designCreativeUploadSchema);
