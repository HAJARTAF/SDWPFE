import mongoose from "mongoose";

const architectureMaterialSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ArchitectureProject" },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: "general" },
    supplier: { type: String, default: "" },
    quantity: { type: String, default: "" },
    unit: { type: String, default: "" },
    referenceUrl: { type: String, default: "" },
    notes: { type: String, default: "" },
    status: { type: String, enum: ["planned", "ordered", "delivered", "installed"], default: "planned" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

architectureMaterialSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ArchitectureMaterial = mongoose.model("ArchitectureMaterial", architectureMaterialSchema);
