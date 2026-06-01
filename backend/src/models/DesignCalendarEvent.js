import mongoose from "mongoose";

const designCalendarEventSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject" },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask", index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    eventType: {
      type: String,
      enum: [
        "meeting",
        "launch",
        "deadline",
        "ad_launch",
        "content_deadline",
        "event",
        "presentation",
        "partnership",
        "campaign_milestone",
        "milestone",
        "review",
        "task_due",
      ],
      default: "meeting",
    },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    audience: {
      type: String,
      enum: ["all", "pm", "designer", "social", "marketing", "client"],
      default: "all",
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designCalendarEventSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignCalendarEvent = mongoose.model("DesignCalendarEvent", designCalendarEventSchema);
