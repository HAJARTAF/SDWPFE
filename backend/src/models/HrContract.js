import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrContractSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "HrEmployee", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    contractType: { type: String, trim: true, default: "permanent" },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    status: { type: String, enum: ["active", "expired", "terminated", "renewed"], default: "active" },
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: "HrDocument" },
    notes: { type: String, default: "" },
  },
  { timestamps: true },
);

hrContractSchema.index({ workspaceId: 1, endDate: 1 });
hrContractSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrContract = mongoose.model("HrContract", hrContractSchema);
