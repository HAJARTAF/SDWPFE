import mongoose from "mongoose";

const teacherNotificationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, trim: true, maxlength: 40 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, trim: true, maxlength: 1000 },
    linkView: { type: String, trim: true, maxlength: 60 },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

teacherNotificationSchema.index({ workspaceId: 1, teacherId: 1, createdAt: -1 });

teacherNotificationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const TeacherNotification = mongoose.model("TeacherNotification", teacherNotificationSchema);
