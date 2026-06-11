import mongoose from "mongoose";

const educationDocumentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    classDocumentId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 4000 },
    course: { type: String, trim: true, maxlength: 120 },
    kind: { type: String, enum: ["pdf", "slides", "syllabus", "resource", "other"], default: "resource" },
    category: {
      type: String,
      enum: [
        "course_materials",
        "td_exercises",
        "tp_resources",
        "assignments",
        "exam_resources",
        "administrative",
      ],
      default: "course_materials",
    },
    fileName: { type: String, trim: true, maxlength: 260 },
    fileType: { type: String, trim: true, maxlength: 20 },
    dataUrl: { type: String },
    url: { type: String },
    mimeType: { type: String },
    size: { type: Number },
    uploadedBy: { type: String, trim: true, maxlength: 120 },
    uploadedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    uploadedByRole: { type: String, enum: ["teacher", "administration", "system"], default: "teacher" },
    destinationType: {
      type: String,
      enum: [
        "entire_department",
        "grade",
        "class",
        "group",
        "student",
        "parent",
        "multiple_classes",
        "multiple_groups",
      ],
      default: "class",
      index: true,
    },
    destinationIds: [{ type: mongoose.Schema.Types.ObjectId, default: [] }],
    assignmentId: { type: mongoose.Schema.Types.ObjectId, ref: "EducationAssignment", default: null },
    classAssignmentId: { type: mongoose.Schema.Types.ObjectId, default: null },
  },
  { timestamps: true }
);

educationDocumentSchema.index({ workspaceId: 1, studentId: 1, course: 1 });
educationDocumentSchema.index({ workspaceId: 1, classDocumentId: 1, destinationType: 1 });

educationDocumentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const EducationDocument = mongoose.model("EducationDocument", educationDocumentSchema);
