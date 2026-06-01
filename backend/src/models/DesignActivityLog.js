import mongoose from "mongoose";

const designActivityLogSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    action: { type: String, required: true, trim: true },
    entityType: {
      type: String,
      enum: ["project", "task", "approval", "file", "comment", "workflow", "campaign", "notification"],
      required: true,
    },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    previousData: { type: mongoose.Schema.Types.Mixed },
    newData: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);

designActivityLogSchema.index({ workspaceId: 1, createdAt: -1 });
designActivityLogSchema.index({ workspaceId: 1, entityType: 1, entityId: 1 });

designActivityLogSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignActivityLog = mongoose.model("DesignActivityLog", designActivityLogSchema);
