import mongoose from "mongoose";

const educationGradeSchema = new mongoose.Schema(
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
    kind: { type: String, enum: ["exam", "assignment", "quiz", "project"], default: "exam" },
    grade: { type: Number, required: true, min: 0 },
    maxGrade: { type: Number, required: true, min: 1 },
    coefficient: { type: Number, required: true, min: 0.1, default: 1 },
    teacherName: { type: String, trim: true, maxlength: 120 },
    comment: { type: String, trim: true, maxlength: 2000 },
    term: { type: String, enum: ["semester1", "semester2", "year"], default: "semester2" },
    publishedAt: { type: Date, default: null },
    visibleToStudent: { type: Boolean, default: false },
    validationStatus: {
      type: String,
      enum: ["pending", "approved", "rejected", "draft"],
      default: "draft",
      index: true,
    },
    submittedForValidationAt: { type: Date, default: null },
    validatedAt: { type: Date, default: null },
    validatorNote: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

educationGradeSchema.index({ workspaceId: 1, studentId: 1, subject: 1 });

educationGradeSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const EducationGrade = mongoose.model("EducationGrade", educationGradeSchema);
