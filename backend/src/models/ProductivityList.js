import mongoose from "mongoose";

const productivityListSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityProject", required: true, index: true },
    folderId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityFolder", default: null },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    order: { type: Number, default: 0 },
    /** Maps to default status bucket for new tasks */
    statusGroup: {
      type: String,
      enum: ["todo", "in_progress", "review", "done"],
      default: "todo",
    },
  },
  { timestamps: true }
);

productivityListSchema.index({ projectId: 1, order: 1 });

productivityListSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityList = mongoose.model("ProductivityList", productivityListSchema);
