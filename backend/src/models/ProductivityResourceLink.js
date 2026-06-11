import mongoose from "mongoose";

const productivityResourceLinkSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityProject", default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    url: { type: String, required: true, trim: true, maxlength: 2000 },
    type: {
      type: String,
      enum: [
        "creative",
        "development",
        "documentation",
        "client",
        "delivery",
        "marketing",
        "research",
        "assets",
        "meeting",
        "other",
      ],
      default: "other",
    },
    visibility: {
      type: String,
      enum: ["workspace", "project", "team", "private"],
      default: "workspace",
    },
    tags: { type: [String], default: [] },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

productivityResourceLinkSchema.index({ workspaceId: 1, createdAt: -1 });

productivityResourceLinkSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityResourceLink = mongoose.model(
  "ProductivityResourceLink",
  productivityResourceLinkSchema,
);
