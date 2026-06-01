import mongoose from "mongoose";

const productivityNotificationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    /** Free-form event id (e.g. daily_log, approval_requested); not limited to a fixed enum. */
    type: { type: String, required: true, trim: true, maxlength: 80 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, trim: true, maxlength: 1000, default: "" },
    linkView: { type: String, trim: true, maxlength: 60 },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

productivityNotificationSchema.index({ userId: 1, workspaceId: 1, createdAt: -1 });

productivityNotificationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    ret.read = Boolean(ret.readAt);
    delete ret._id;
  },
});

export const ProductivityNotification = mongoose.model(
  "ProductivityNotification",
  productivityNotificationSchema
);
