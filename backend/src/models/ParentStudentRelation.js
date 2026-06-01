import mongoose from "mongoose";

/** Links a parent (viewer) account to a student in a workspace. */
const parentStudentRelationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    parentUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    studentUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    relationship: { type: String, trim: true, maxlength: 60, default: "Parent" },
    contactEmail: { type: String, trim: true, maxlength: 200 },
    contactPhone: { type: String, trim: true, maxlength: 40 },
    emergencyContact: { type: String, trim: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

parentStudentRelationSchema.index(
  { workspaceId: 1, parentUserId: 1, studentUserId: 1 },
  { unique: true }
);

parentStudentRelationSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const ParentStudentRelation = mongoose.model("ParentStudentRelation", parentStudentRelationSchema);
