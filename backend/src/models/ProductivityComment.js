import mongoose from "mongoose";

const productivityCommentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    entityType: {
      type: String,
      enum: ["task", "document", "calendar_entry", "daily_log", "project", "resource"],
      required: true,
    },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

productivityCommentSchema.index({ workspaceId: 1, entityType: 1, entityId: 1, createdAt: 1 });

productivityCommentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityComment = mongoose.model("ProductivityComment", productivityCommentSchema);
