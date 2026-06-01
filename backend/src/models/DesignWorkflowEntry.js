import mongoose from "mongoose";

const attachmentSchema = {
  name: { type: String, default: "" },
  url: { type: String, default: "" },
  mimeType: { type: String, default: "" },
};

const designWorkflowEntrySchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask", index: true },
    /** Calendar day (UTC midnight normalized) */
    workDate: { type: Date, required: true, index: true },
    entryType: {
      type: String,
      enum: ["daily_report", "task_update", "pm_note", "worklog"],
      default: "daily_report",
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "" },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    status: {
      type: String,
      enum: ["started", "in_progress", "waiting_review", "blocked", "completed"],
      default: "in_progress",
    },
    blockers: { type: String, default: "" },
    workedHours: { type: Number, min: 0, default: 0 },
    attachments: [attachmentSchema],
    notes: { type: String, default: "" },
    visibility: {
      type: String,
      enum: ["internal", "team", "pm_only", "client_visible"],
      default: "team",
    },
    pmReviewStatus: {
      type: String,
      enum: ["pending", "reviewed", "changes_requested", "approved"],
      default: "pending",
    },
    pmReviewNote: { type: String, default: "" },
  },
  { timestamps: true }
);

designWorkflowEntrySchema.index({ workspaceId: 1, workDate: -1 });
designWorkflowEntrySchema.index({ workspaceId: 1, userId: 1, workDate: -1 });

designWorkflowEntrySchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignWorkflowEntry = mongoose.model("DesignWorkflowEntry", designWorkflowEntrySchema);
