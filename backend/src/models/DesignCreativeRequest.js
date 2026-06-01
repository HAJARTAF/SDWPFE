import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    name: { type: String, default: "" },
    url: { type: String, default: "" },
    mimeType: { type: String, default: "" },
  },
  { _id: false }
);

const designCreativeRequestSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject" },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" },
    postId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignContentPost" },
    designTaskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "" },
    dimensions: { type: String, default: "" },
    platform: { type: String, default: "Instagram" },
    deadline: { type: Date },
    priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
    status: {
      type: String,
      enum: ["open", "in_progress", "revision", "completed", "cancelled"],
      default: "open",
    },
    assignedDesignerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    references: [{ type: String }],
    attachments: [attachmentSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designCreativeRequestSchema.index({ workspaceId: 1, status: 1, assignedDesignerId: 1 });

designCreativeRequestSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignCreativeRequest = mongoose.model("DesignCreativeRequest", designCreativeRequestSchema);
