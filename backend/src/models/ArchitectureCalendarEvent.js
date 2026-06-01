import mongoose from "mongoose";

const architectureCalendarEventSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ArchitectureProject" },
    title: { type: String, required: true, trim: true },
    eventType: {
      type: String,
      enum: ["meeting", "site_visit", "deadline", "validation", "delivery", "other"],
      default: "meeting",
    },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    location: { type: String, default: "" },
    audience: { type: String, enum: ["all", "architect", "site", "client"], default: "all" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

architectureCalendarEventSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ArchitectureCalendarEvent = mongoose.model("ArchitectureCalendarEvent", architectureCalendarEventSchema);
