import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrRecruitmentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "HrDepartment" },
    description: { type: String, default: "", maxlength: 8000 },
    status: { type: String, enum: ["open", "paused", "closed"], default: "open" },
    location: { type: String, default: "" },
    employmentType: { type: String, default: "full_time" },
    salaryRange: { type: String, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

hrRecruitmentSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrRecruitment = mongoose.model("HrRecruitment", hrRecruitmentSchema);
