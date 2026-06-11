import mongoose from "mongoose";

const attendanceRecordSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null, index: true },
    groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null, index: true },
    sessionId: { type: String, trim: true, maxlength: 180, index: true },
    sessionTitle: { type: String, trim: true, maxlength: 200 },
    subject: { type: String, trim: true, maxlength: 120 },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    teacherName: { type: String, trim: true, maxlength: 200 },
    startTime: { type: String, trim: true, maxlength: 5 },
    endTime: { type: String, trim: true, maxlength: 5 },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    date: { type: Date, required: true, index: true },
    course: { type: String, required: true, trim: true, maxlength: 120 },
    status: {
      type: String,
      enum: ["present", "absent", "late", "excused"],
      required: true,
    },
    minutesLate: { type: Number, default: 0 },
    note: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

attendanceRecordSchema.index({ workspaceId: 1, studentId: 1, date: -1 });
attendanceRecordSchema.index({ tenantId: 1, workspaceId: 1, sessionId: 1, studentId: 1 });

attendanceRecordSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const AttendanceRecord = mongoose.model("AttendanceRecord", attendanceRecordSchema);
