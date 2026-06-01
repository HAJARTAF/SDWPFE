import mongoose from "mongoose";

const productivityActivityLogSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    type: { type: String, required: true, trim: true, maxlength: 80 },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    body: { type: String, trim: true, maxlength: 500, default: "" },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityProject", default: null },
    entityType: { type: String, trim: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

productivityActivityLogSchema.index({ workspaceId: 1, createdAt: -1 });

productivityActivityLogSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityActivityLog = mongoose.model(
  "ProductivityActivityLog",
  productivityActivityLogSchema,
);
