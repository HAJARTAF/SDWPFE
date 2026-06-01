import mongoose from "mongoose";

const designProjectActivitySchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: {
      type: String,
      enum: [
        "project_created",
        "project_updated",
        "task_created",
        "task_moved",
        "task_assigned",
        "comment_added",
        "file_uploaded",
        "task_updated",
        "task_completed",
        "approval_requested",
        "calendar_review",
        "client_added",
        "deliverable_added",
        "workflow_entry",
        "daily_report",
        "task_progress",
        "approval_approved",
        "approval_rejected",
        "approval_revision",
        "post_created",
        "post_updated",
        "creative_request_created",
        "creative_request_updated",
        "budget_allocated",
        "campaign_created",
        "strategy_updated",
        "calendar_event_created",
        "approval_reviewed",
        "launch_workflow",
        "asset_uploaded",
        "asset_version_added",
      ],
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

designProjectActivitySchema.index({ workspaceId: 1, createdAt: -1 });

designProjectActivitySchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignProjectActivity = mongoose.model(
  "DesignProjectActivity",
  designProjectActivitySchema
);
