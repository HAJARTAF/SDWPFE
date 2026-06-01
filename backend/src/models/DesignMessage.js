import mongoose from "mongoose";

const designMessageSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    assignedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User", index: true }],
    visibility: { type: String, enum: ["internal", "team", "client"], default: "team" },
    permissions: {
      canView: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canReply: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    },
    threadKey: { type: String, default: "", index: true },
    subject: { type: String, default: "" },
    body: { type: String, required: true },
    mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    attachments: [{ name: String, url: String, mimeType: String, size: Number }],
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

export const DesignMessage = mongoose.model("DesignMessage", designMessageSchema);
