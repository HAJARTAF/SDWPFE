import mongoose from "mongoose";

const architectureNotificationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: {
      type: String,
      enum: [
        "revision_request",
        "plan_upload",
        "validation",
        "site_update",
        "deadline",
        "task_assigned",
        "message",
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

architectureNotificationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ArchitectureNotification = mongoose.model("ArchitectureNotification", architectureNotificationSchema);
