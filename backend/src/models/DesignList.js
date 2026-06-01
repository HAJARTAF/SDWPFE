import mongoose from "mongoose";

const designListSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", required: true, index: true },
    name: { type: String, required: true, trim: true },
    statusGroup: { type: String, enum: ["todo", "in_progress", "review", "done"], required: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

designListSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignList = mongoose.model("DesignList", designListSchema);
