import mongoose from "mongoose";

/** Project-scoped role assignment (architecture project engine). */
export const PROJECT_ROLES = {
  PROJECT_LEAD: "project_lead",
  ARCHITECT: "architect",
  TECHNICIAN: "technician",
  CLIENT: "client",
};

const projectUserSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ArchitectureProject", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectRole: {
      type: String,
      enum: Object.values(PROJECT_ROLES),
      required: true,
    },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

projectUserSchema.index({ projectId: 1, userId: 1 }, { unique: true });
projectUserSchema.index({ tenantId: 1, workspaceId: 1, userId: 1 });

projectUserSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProjectUser = mongoose.model("ProjectUser", projectUserSchema);
