import mongoose from "mongoose";

const designDailyWorkflowSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    date: { type: Date, required: true, index: true },
    completedTasks: [{ type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" }],
    inProgressTasks: [{ type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" }],
    blockers: [{ type: String, trim: true }],
    workedHours: { type: Number, min: 0, default: 0 },
    progressPercentage: { type: Number, min: 0, max: 100, default: 0 },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

designDailyWorkflowSchema.index({ workspaceId: 1, date: -1 });
designDailyWorkflowSchema.index(
  { workspaceId: 1, userId: 1, projectId: 1, date: 1 },
  { unique: true }
);

designDailyWorkflowSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignDailyWorkflow = mongoose.model("DesignDailyWorkflow", designDailyWorkflowSchema);
