import mongoose from "mongoose";

const educationAnnouncementSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    content: { type: String, required: true, trim: true, maxlength: 8000 },
    attachments: [
      {
        name: { type: String },
        url: { type: String },
        mimeType: { type: String },
      },
    ],
    pinned: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["published", "archived", "draft"],
      default: "published",
      index: true,
    },
    archivedAt: { type: Date, default: null },
    audience: {
      type: String,
      enum: ["all", "teachers", "parents", "students", "grade", "group"],
      default: "all",
    },
    targetGradeId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null },
    targetGroupId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null },
    audienceTargets: [
      {
        type: {
          type: String,
          enum: ["all", "students", "teachers", "parents", "managers", "grade", "group"],
          required: true,
        },
        workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null },
      },
    ],
  },
  { timestamps: true }
);

educationAnnouncementSchema.index({ workspaceId: 1, createdAt: -1 });
educationAnnouncementSchema.index({ workspaceId: 1, status: 1, createdAt: -1 });

educationAnnouncementSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const EducationAnnouncement = mongoose.model("EducationAnnouncement", educationAnnouncementSchema);
