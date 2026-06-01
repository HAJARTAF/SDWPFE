import mongoose from "mongoose";

const NOTIFICATION_TYPES = [
  "assignment",
  "exam",
  "grade",
  "message",
  "announcement",
  "deadline",
  "attendance",
  "request",
  "document",
  "timetable",
];

const studentNotificationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, trim: true, maxlength: 1000 },
    linkView: { type: String, trim: true, maxlength: 60 },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

studentNotificationSchema.index({ workspaceId: 1, studentId: 1, createdAt: -1 });

studentNotificationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    ret.read = Boolean(ret.readAt);
    delete ret._id;
  },
});

export const NOTIFICATION_TYPES_ENUM = NOTIFICATION_TYPES;
export const StudentNotification = mongoose.model("StudentNotification", studentNotificationSchema);
