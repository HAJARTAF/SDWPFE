import mongoose from "mongoose";

const assignmentSubmissionSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EducationAssignment",
      required: true,
      index: true,
    },
    classAssignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ClassAssignment",
      default: null,
      index: true,
    },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    files: [
      {
        name: { type: String, required: true },
        mimeType: { type: String },
        size: { type: Number },
        url: { type: String },
        dataUrl: { type: String },
      },
    ],
    note: { type: String, trim: true, maxlength: 2000 },
    submittedAt: { type: Date, default: Date.now },
    isLate: { type: Boolean, default: false },
  },
  { timestamps: true }
);

assignmentSubmissionSchema.index({ assignmentId: 1, studentId: 1 }, { unique: true });

assignmentSubmissionSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const AssignmentSubmission = mongoose.model("AssignmentSubmission", assignmentSubmissionSchema);
