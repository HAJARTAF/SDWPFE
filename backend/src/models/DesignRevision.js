import mongoose from "mongoose";

const designRevisionSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", required: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    title: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["pending", "in_review", "needs_revision", "minor_changes", "approved", "rejected", "final_approved"],
      default: "pending",
    },
    uploadId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCreativeUpload" },
    feedback: { type: String, default: "" },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    assigneeId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    dueDate: { type: Date },
  },
  { timestamps: true }
);

designRevisionSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignRevision = mongoose.model("DesignRevision", designRevisionSchema);
