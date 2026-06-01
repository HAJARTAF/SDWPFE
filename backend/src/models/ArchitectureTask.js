import mongoose from "mongoose";

const architectureTaskSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ArchitectureProject", required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    taskType: {
      type: String,
      enum: ["plan_update", "facade", "render", "dimension", "technical_fix", "client_request", "general"],
      default: "general",
    },
    workflowStatus: {
      type: String,
      enum: ["pending", "in_progress", "waiting_validation", "approved", "completed"],
      default: "pending",
    },
    priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
    dueDate: { type: Date },
    assigneeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    source: { type: String, enum: ["site_lead", "client", "revision", "internal"], default: "internal" },
    planId: { type: mongoose.Schema.Types.ObjectId, ref: "ArchitecturePlan" },
    notes: { type: String, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

architectureTaskSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ArchitectureTask = mongoose.model("ArchitectureTask", architectureTaskSchema);
