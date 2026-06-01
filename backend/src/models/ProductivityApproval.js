import mongoose from "mongoose";

const productivityApprovalSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityProject", default: null },
    entityType: {
      type: String,
      enum: ["task", "document", "daily_log", "calendar_entry", "delivery"],
      required: true,
    },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "revision_requested"],
      default: "pending",
    },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewComment: { type: String, trim: true, maxlength: 2000, default: "" },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

productivityApprovalSchema.index({ workspaceId: 1, status: 1, createdAt: -1 });

productivityApprovalSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityApproval = mongoose.model("ProductivityApproval", productivityApprovalSchema);
