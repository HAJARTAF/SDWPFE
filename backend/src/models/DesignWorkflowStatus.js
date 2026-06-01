import mongoose from "mongoose";

const designWorkflowStatusSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask", index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    visibility: { type: String, enum: ["internal", "team", "client"], default: "team" },
    permissions: {
      canView: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canEdit: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    },
    status: {
      type: String,
      enum: ["todo", "in_progress", "blocked", "review", "approved", "delivered", "archived"],
      required: true,
    },
    summary: { type: String, default: "" },
    blockers: [{ type: String }],
    nextStep: { type: String, default: "" },
  },
  { timestamps: true }
);

export const DesignWorkflowStatus = mongoose.model("DesignWorkflowStatus", designWorkflowStatusSchema);
