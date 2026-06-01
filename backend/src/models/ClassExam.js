import mongoose from "mongoose";

/** Workspace-level exam definition; grades stored per student in EducationGrade.classExamId */
const classExamSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    /**
     * Teacher primarily responsible for the exam (may differ from createdBy when
     * an admin schedules on behalf of a teacher).
     */
    teacherUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    /** Snapshot name for easy display without extra joins. */
    teacherName: { type: String, trim: true, maxlength: 200, default: "" },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    examType: {
      type: String,
      enum: ["midterm", "final", "quiz", "oral", "practical"],
      default: "midterm",
    },
    scheduledAt: { type: Date, required: true, index: true },
    durationMinutes: { type: Number, default: 120 },
    room: { type: String, trim: true, maxlength: 80 },
    coefficient: { type: Number, default: 1, min: 0.1 },
    maxGrade: { type: Number, default: 20, min: 1 },
    status: { type: String, enum: ["upcoming", "grading", "completed", "cancelled"], default: "upcoming" },
  },
  { timestamps: true }
);

classExamSchema.index({ workspaceId: 1, scheduledAt: 1 });

classExamSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ClassExam = mongoose.model("ClassExam", classExamSchema);
