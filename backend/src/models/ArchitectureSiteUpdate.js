import mongoose from "mongoose";

const architectureSiteUpdateSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ArchitectureProject", required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    milestone: { type: String, default: "" },
    phaseCompleted: { type: String, default: "" },
    progressPct: { type: Number, default: 0, min: 0, max: 100 },
    photoUrls: [{ type: String }],
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updateType: { type: String, enum: ["progress", "issue", "milestone", "photo"], default: "progress" },
  },
  { timestamps: true }
);

architectureSiteUpdateSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ArchitectureSiteUpdate = mongoose.model("ArchitectureSiteUpdate", architectureSiteUpdateSchema);
