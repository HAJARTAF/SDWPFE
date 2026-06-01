import mongoose from "mongoose";

/** Keep in sync with StudentEvent EVENT_TYPES_ENUM (fan-out validation). */
const EVENT_TYPES = [
  "exam",
  "assignment",
  "class",
  "meeting",
  "presentation",
  "tp",
  "td",
  "exercise",
  "quiz",
  "workshop",
  "oral",
];
const PRIORITIES = ["low", "medium", "high"];

/** Class schedule / calendar events (teacher-managed, workspace-scoped). */
const workspaceEventSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    course: { type: String, trim: true, maxlength: 120 },
    room: { type: String, trim: true, maxlength: 80 },
    classGroup: { type: String, trim: true, maxlength: 120 },
    eventType: { type: String, enum: EVENT_TYPES, required: true },
    priority: { type: String, enum: PRIORITIES, default: "medium" },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true },
    description: { type: String, trim: true, maxlength: 2000 },
    relatedId: { type: mongoose.Schema.Types.ObjectId, default: null },
    relatedKind: { type: String, enum: ["assignment", "exam", null], default: null },
  },
  { timestamps: true }
);

workspaceEventSchema.index({ workspaceId: 1, startAt: 1 });

workspaceEventSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const WorkspaceEvent = mongoose.model("WorkspaceEvent", workspaceEventSchema);
