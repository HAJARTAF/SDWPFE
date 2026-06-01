import mongoose from "mongoose";

const educationExamSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    classExamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ClassExam",
      default: null,
      index: true,
    },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    examType: { type: String, enum: ["midterm", "final", "quiz", "oral", "practical"], default: "midterm" },
    teacherName: { type: String, trim: true, maxlength: 120 },
    scheduledAt: { type: Date, required: true, index: true },
    durationMinutes: { type: Number, default: 120 },
    room: { type: String, trim: true, maxlength: 80 },
    status: { type: String, enum: ["upcoming", "completed", "cancelled"], default: "upcoming" },
  },
  { timestamps: true }
);

educationExamSchema.index({ workspaceId: 1, studentId: 1, scheduledAt: 1 });

educationExamSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const EducationExam = mongoose.model("EducationExam", educationExamSchema);
