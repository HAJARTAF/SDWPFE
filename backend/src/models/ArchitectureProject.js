import mongoose from "mongoose";

const architectureProjectSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    projectType: {
      type: String,
      enum: ["residential", "commercial", "renovation", "public", "other"],
      default: "residential",
    },
    clientName: { type: String, default: "" },
    clientEmail: { type: String, default: "" },
    clientPhone: { type: String, default: "" },
    location: { type: String, default: "" },
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", default: null },
    phase: { type: String, default: "design" },
    status: { type: String, enum: ["active", "on_hold", "completed", "archived"], default: "active" },
    /** Project engine lifecycle: initialized = engine ran; active = workflow in progress */
    workflowStatus: {
      type: String,
      enum: ["initialized", "active"],
      default: "initialized",
    },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    budget: { type: Number, default: 0 },
    startDate: { type: Date },
    deadline: { type: Date },
    memberIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    clientUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

architectureProjectSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ArchitectureProject = mongoose.model("ArchitectureProject", architectureProjectSchema);
