import mongoose from "mongoose";

const designProjectCommentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject" },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignTask" },
    deliverableId: { type: mongoose.Schema.Types.ObjectId },
    uploadId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCreativeUpload" },
    calendarEventId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCalendarEvent" },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProjectComment" },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true },
    taggedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    attachments: [{ name: String, url: String, mimeType: String }],
    status: { type: String, enum: ["open", "addressed", "resolved"], default: "open" },
    context: { type: String, enum: ["project", "task", "workflow", "deliverable", "calendar"], default: "project" },
  },
  { timestamps: true }
);

designProjectCommentSchema.index({ projectId: 1, createdAt: -1 });

designProjectCommentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignProjectComment = mongoose.model(
  "DesignProjectComment",
  designProjectCommentSchema
);
