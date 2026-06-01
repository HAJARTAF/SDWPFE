import mongoose from "mongoose";

/** Historical task progress snapshots linked to workflow entries */
const designTaskProgressSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", required: true, index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    workflowEntryId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignWorkflowEntry" },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    status: { type: String, default: "" },
    note: { type: String, default: "" },
    workedHours: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true }
);

designTaskProgressSchema.index({ taskId: 1, createdAt: -1 });

designTaskProgressSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignTaskProgress = mongoose.model("DesignTaskProgress", designTaskProgressSchema);
