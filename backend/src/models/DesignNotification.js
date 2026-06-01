import mongoose from "mongoose";

const designNotificationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    message: { type: String, default: "" },
    relatedEntity: {
      entityType: { type: String, default: "" },
      entityId: { type: String, default: "" },
      projectId: { type: String, default: "" },
    },
    read: { type: Boolean, default: false },
    type: {
      type: String,
      enum: [
        "approval",
        "delayed_content",
        "scheduled_post",
        "campaign_deadline",
        "message",
        "creative_request",
        "design_ready",
        "budget_alert",
        "budget_allocated",
        "budget_request_approved",
        "budget_request_rejected",
        "overspending_alert",
        "task_assigned",
        "revision_request",
        "workflow_update",
        "daily_report",
        "workflow_comment",
      ],
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    linkKind: { type: String, default: "" },
    linkId: { type: String, default: "" },
    readAt: { type: Date },
  },
  { timestamps: true }
);

designNotificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });

designNotificationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignNotification = mongoose.model("DesignNotification", designNotificationSchema);
