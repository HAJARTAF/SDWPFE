import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrDepartmentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    managerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    description: { type: String, default: "", maxlength: 2000 },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true },
);

hrDepartmentSchema.index({ workspaceId: 1, name: 1 });
hrDepartmentSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrDepartment = mongoose.model("HrDepartment", hrDepartmentSchema);
