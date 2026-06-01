import mongoose from "mongoose";

export const CLIENT_PERMISSIONS = ["view", "comment", "approve", "download"];

export const CLIENT_RELATION_STATUS = {
  ACTIVE: "active",
  PENDING: "pending",
};

const projectClientRelationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "ArchitectureProject", required: true, index: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    permissions: {
      type: [String],
      enum: CLIENT_PERMISSIONS,
      default: ["view", "comment", "approve"],
    },
    status: {
      type: String,
      enum: Object.values(CLIENT_RELATION_STATUS),
      default: CLIENT_RELATION_STATUS.ACTIVE,
    },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    linkedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

projectClientRelationSchema.index({ projectId: 1, clientId: 1 }, { unique: true });
projectClientRelationSchema.index({ tenantId: 1, workspaceId: 1, clientId: 1, status: 1 });

projectClientRelationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ProjectClientRelation = mongoose.model("ProjectClientRelation", projectClientRelationSchema);
