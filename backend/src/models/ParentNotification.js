import mongoose from "mongoose";

const NOTIFICATION_TYPES = [
  "assignment",
  "exam",
  "grade",
  "message",
  "announcement",
  "deadline",
  "attendance",
  "alert",
  "document",
];

const parentNotificationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    parentUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, trim: true, maxlength: 1000 },
    linkView: { type: String, trim: true, maxlength: 60 },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

parentNotificationSchema.index({ workspaceId: 1, parentUserId: 1, createdAt: -1 });

parentNotificationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    ret.read = Boolean(ret.readAt);
    delete ret._id;
  },
});

export const ParentNotification = mongoose.model("ParentNotification", parentNotificationSchema);
