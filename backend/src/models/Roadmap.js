import mongoose from "mongoose";

const roadmapCommentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const roadmapActivitySchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true, maxlength: 120 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    timestamp: { type: Date, default: Date.now },
    before: { type: mongoose.Schema.Types.Mixed },
    after: { type: mongoose.Schema.Types.Mixed },
  },
  { _id: true },
);

const roadmapItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, trim: true, maxlength: 8000, default: "" },
    type: {
      type: String,
      enum: ["milestone", "task", "feature"],
      default: "task",
    },
    status: {
      type: String,
      enum: ["not_started", "in_progress", "completed"],
      default: "not_started",
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    dueDate: { type: Date, default: null },
    /** Linked startup sector task (Kanban board) */
    startupTaskId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupTask", default: null, index: true },
    comments: { type: [roadmapCommentSchema], default: [] },
    activityLog: { type: [roadmapActivitySchema], default: [] },
  },
  { _id: true, timestamps: true },
);

const roadmapPhaseSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    order: { type: Number, default: 0 },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ["not_started", "in_progress", "completed"],
      default: "not_started",
    },
    items: { type: [roadmapItemSchema], default: [] },
  },
  { _id: true, timestamps: true },
);

const roadmapSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
      index: true,
    },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ProductivityProject", default: null },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 8000, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    phases: { type: [roadmapPhaseSchema], default: [] },
  },
  { timestamps: true },
);

roadmapSchema.index({ tenantId: 1, workspaceId: 1 });
roadmapSchema.index({ workspaceId: 1, projectId: 1 });

roadmapSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    if (Array.isArray(ret.phases)) {
      ret.phases = ret.phases.map((phase) => {
        const p = { ...phase, id: phase._id };
        delete p._id;
        if (Array.isArray(p.items)) {
          p.items = p.items.map((item) => {
            const it = { ...item, id: item._id };
            delete it._id;
            if (Array.isArray(it.comments)) {
              it.comments = it.comments.map((c) => {
                const cm = { ...c, id: c._id };
                delete cm._id;
                return cm;
              });
            }
            return it;
          });
        }
        return p;
      });
    }
    return ret;
  },
});

export const Roadmap = mongoose.model("Roadmap", roadmapSchema);
