import mongoose from "mongoose";

const SUBMISSION_STATUSES = ["pending", "submitted", "late", "graded"];

const educationAssignmentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    classAssignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ClassAssignment",
      default: null,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    course: { type: String, required: true, trim: true, maxlength: 120 },
    teacherName: { type: String, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 4000 },
    deadline: { type: Date, required: true, index: true },
    submissionRequired: { type: Boolean, default: true },
    status: { type: String, enum: SUBMISSION_STATUSES, default: "pending" },
    grade: { type: String, trim: true, maxlength: 20 },
    maxGrade: { type: String, trim: true, maxlength: 20 },
    teacherComment: { type: String, trim: true, maxlength: 2000 },
    attachments: [
      {
        name: { type: String, required: true },
        url: { type: String },
        mimeType: { type: String },
        size: { type: Number },
      },
    ],
  },
  { timestamps: true }
);

educationAssignmentSchema.index({ workspaceId: 1, studentId: 1, deadline: 1 });

educationAssignmentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const SUBMISSION_STATUSES_ENUM = SUBMISSION_STATUSES;
export const EducationAssignment = mongoose.model("EducationAssignment", educationAssignmentSchema);
