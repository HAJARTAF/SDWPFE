import mongoose from "mongoose";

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

const studentEventSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    course: { type: String, trim: true, maxlength: 120 },
    teacherName: { type: String, trim: true, maxlength: 120 },
    eventType: { type: String, enum: EVENT_TYPES, required: true },
    priority: { type: String, enum: PRIORITIES, default: "medium" },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true },
    room: { type: String, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 1000 },
    relatedId: { type: mongoose.Schema.Types.ObjectId, default: null },
    relatedKind: { type: String, enum: ["assignment", "exam", null], default: null },
    workspaceEventId: { type: mongoose.Schema.Types.ObjectId, ref: "WorkspaceEvent", default: null, index: true },
  },
  { timestamps: true }
);

studentEventSchema.index({ workspaceId: 1, studentId: 1, startAt: 1 });

studentEventSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const EVENT_TYPES_ENUM = EVENT_TYPES;
export const StudentEvent = mongoose.model("StudentEvent", studentEventSchema);
