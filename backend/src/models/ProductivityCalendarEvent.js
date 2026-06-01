import mongoose from "mongoose";

const productivityCalendarEventSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityProject", default: null },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityTask", default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2000, default: "" },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    eventType: {
      type: String,
      enum: [
        "meeting",
        "deadline",
        "reminder",
        "milestone",
        "task",
        "progress-update",
        "delivery",
        "review",
        "note",
        "blocker",
      ],
      default: "meeting",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
    },
    status: {
      type: String,
      enum: ["planned", "in_progress", "completed", "blocked"],
      default: "planned",
    },
    completionPercentage: { type: Number, default: 0, min: 0, max: 100 },
    links: [{ title: String, url: String }],
    attachments: [{ name: String, url: String, mimeType: String }],
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    allDay: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

productivityCalendarEventSchema.index({ workspaceId: 1, startAt: 1 });
productivityCalendarEventSchema.index({ workspaceId: 1, userId: 1, startAt: 1 });

productivityCalendarEventSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityCalendarEvent = mongoose.model(
  "ProductivityCalendarEvent",
  productivityCalendarEventSchema
);
