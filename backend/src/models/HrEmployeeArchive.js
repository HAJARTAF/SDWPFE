import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrEmployeeArchiveSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    archivedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reason: { type: String, default: "", maxlength: 500 },
  },
  { timestamps: true },
);

hrEmployeeArchiveSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrEmployeeArchive = mongoose.model("HrEmployeeArchive", hrEmployeeArchiveSchema);
