import mongoose from "mongoose";

/** Class-wide assignment created by a teacher (fan-out to students via EducationAssignment). */
const classAssignmentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    course: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 8000 },
    deadline: { type: Date, required: true, index: true },
    submissionRequired: { type: Boolean, default: true },
    attachments: [
      {
        name: { type: String, required: true },
        url: { type: String },
        mimeType: { type: String },
        size: { type: Number },
      },
    ],
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);

classAssignmentSchema.index({ workspaceId: 1, deadline: 1 });

classAssignmentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ClassAssignment = mongoose.model("ClassAssignment", classAssignmentSchema);
