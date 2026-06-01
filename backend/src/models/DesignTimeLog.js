import mongoose from "mongoose";

const designTimeLogSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask", index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    assignedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    visibility: { type: String, enum: ["internal", "team", "client"], default: "team" },
    permissions: {
      canView: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canEdit: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    },
    minutes: { type: Number, required: true, min: 1 },
    note: { type: String, default: "" },
    loggedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const DesignTimeLog = mongoose.model("DesignTimeLog", designTimeLogSchema);
