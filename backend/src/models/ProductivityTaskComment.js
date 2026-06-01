import mongoose from "mongoose";

const productivityTaskCommentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityTask", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
  },
  { timestamps: true }
);

productivityTaskCommentSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityTaskComment = mongoose.model(
  "ProductivityTaskComment",
  productivityTaskCommentSchema
);
