import mongoose from "mongoose";

const productivityDashboardWidgetSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    widgetType: {
      type: String,
      enum: ["tasks_summary", "chart", "calendar_preview", "activity", "overdue", "messages"],
      required: true,
    },
    title: { type: String, trim: true, maxlength: 80 },
    layout: {
      x: { type: Number, default: 0 },
      y: { type: Number, default: 0 },
      w: { type: Number, default: 1 },
      h: { type: Number, default: 1 },
    },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

productivityDashboardWidgetSchema.index({ workspaceId: 1, userId: 1 });

productivityDashboardWidgetSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityDashboardWidget = mongoose.model(
  "ProductivityDashboardWidget",
  productivityDashboardWidgetSchema
);
