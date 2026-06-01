import mongoose from "mongoose";

const linkSchema = new mongoose.Schema(
  { title: { type: String, trim: true }, url: { type: String, trim: true } },
  { _id: false },
);

const attachmentSchema = new mongoose.Schema(
  { name: String, url: String, mimeType: String },
  { _id: false },
);

const productivityDailyLogSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityProject", default: null },
    relatedTaskId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityTask", default: null },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, trim: true, maxlength: 8000, default: "" },
    logDate: { type: Date, required: true, index: true },
    timeSpentMinutes: { type: Number, default: 0, min: 0 },
    completionPercentage: { type: Number, default: 0, min: 0, max: 100 },
    blockers: { type: String, trim: true, maxlength: 2000, default: "" },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
    },
    status: {
      type: String,
      enum: ["in_progress", "completed", "blocked", "planned"],
      default: "in_progress",
    },
    attachments: { type: [attachmentSchema], default: [] },
    links: { type: [linkSchema], default: [] },
    notes: { type: String, trim: true, maxlength: 4000, default: "" },
    approvalStatus: {
      type: String,
      enum: ["none", "pending", "approved", "rejected", "revision_requested"],
      default: "none",
    },
  },
  { timestamps: true },
);

productivityDailyLogSchema.index({ workspaceId: 1, logDate: -1 });
productivityDailyLogSchema.index({ workspaceId: 1, userId: 1, logDate: -1 });

productivityDailyLogSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityDailyLog = mongoose.model("ProductivityDailyLog", productivityDailyLogSchema);
