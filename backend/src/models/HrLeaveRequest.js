import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrLeaveRequestSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "HrEmployee", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    leaveType: {
      type: String,
      enum: ["paid_leave", "sick_leave", "vacation", "maternity", "emergency", "remote_work"],
      required: true,
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    reason: { type: String, default: "", maxlength: 4000 },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "cancelled"],
      default: "pending",
    },
    hrComment: { type: String, default: "" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
  },
  { timestamps: true },
);

hrLeaveRequestSchema.index({ workspaceId: 1, status: 1 });
hrLeaveRequestSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrLeaveRequest = mongoose.model("HrLeaveRequest", hrLeaveRequestSchema);
