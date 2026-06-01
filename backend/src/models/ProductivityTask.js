import mongoose from "mongoose";

const subtaskSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    done: { type: Boolean, default: false },
  },
  { _id: false }
);

const attachmentSchema = new mongoose.Schema(
  {
    name: String,
    mimeType: String,
    url: String,
  },
  { _id: false }
);

const productivityTaskSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityProject", required: true, index: true },
    listId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityList", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, trim: true, maxlength: 8000, default: "" },
    status: {
      type: String,
      enum: ["todo", "in_progress", "review", "done"],
      default: "todo",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
    },
    labels: { type: [String], default: [] },
    dueDate: { type: Date, default: null },
    assigneeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    order: { type: Number, default: 0 },
    subtasks: { type: [subtaskSchema], default: [] },
    attachments: { type: [attachmentSchema], default: [] },
    isPersonal: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

productivityTaskSchema.index({ listId: 1, order: 1 });
productivityTaskSchema.index({ workspaceId: 1, status: 1, dueDate: 1 });
productivityTaskSchema.index({ workspaceId: 1, createdBy: 1, isPersonal: 1 });

productivityTaskSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProductivityTask = mongoose.model("ProductivityTask", productivityTaskSchema);
