import mongoose from "mongoose";

/** Leave, absence justification, reservation — workflow for department head approval. */
const educationRequestSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    requesterUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    requesterRole: { type: String, trim: true, maxlength: 40 },
    requestType: {
      type: String,
      enum: [
        "absence",
        "leave",
        "reservation",
        "schedule",
        "room",
        "exam",
        "technical",
        "document",
        "transfer",
        "extra_session",
        "other",
      ],
      default: "absence",
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 4000 },
    dateFrom: { type: Date, default: null },
    dateTo: { type: Date, default: null },
    status: {
      type: String,
      enum: ["pending", "under_review", "approved", "declined", "rejected"],
      default: "pending",
      index: true,
    },
    reviewerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewerNote: { type: String, trim: true, maxlength: 2000 },
    reviewedAt: { type: Date, default: null },
    course: { type: String, trim: true, maxlength: 120 },
  },
  { timestamps: true }
);

educationRequestSchema.index({ workspaceId: 1, status: 1, createdAt: -1 });

educationRequestSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const EducationRequest = mongoose.model("EducationRequest", educationRequestSchema);
