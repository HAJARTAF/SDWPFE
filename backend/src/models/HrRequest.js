import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrRequestSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "HrEmployee" },
    requestType: {
      type: String,
      enum: [
        "leave",
        "salary_advance",
        "document",
        "remote_work",
        "equipment",
        "schedule_change",
        "reimbursement",
        "complaint",
        "other",
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, default: "", maxlength: 8000 },
    status: {
      type: String,
      enum: ["pending", "in_review", "approved", "rejected", "cancelled"],
      default: "pending",
    },
    priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
    hrResponse: { type: String, default: "" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

hrRequestSchema.index({ workspaceId: 1, status: 1 });
hrRequestSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrRequest = mongoose.model("HrRequest", hrRequestSchema);
