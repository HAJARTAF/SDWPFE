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

const architecturePlanSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ArchitectureProject", required: true, index: true },
    title: { type: String, required: true, trim: true },
    planType: {
      type: String,
      enum: ["floor_plan", "facade", "section", "render", "technical", "bim_export", "other"],
      default: "floor_plan",
    },
    fileName: { type: String, default: "" },
    fileUrl: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    fileSize: { type: Number, default: 0 },
    versions: [versionSchema],
    currentVersion: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ["draft", "in_review", "approved", "rejected", "superseded"],
      default: "draft",
    },
    annotations: { type: String, default: "" },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    canViewRoles: [{ type: String }],
  },
  { timestamps: true }
);

architecturePlanSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ArchitecturePlan = mongoose.model("ArchitecturePlan", architecturePlanSchema);
