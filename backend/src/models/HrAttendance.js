import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrAttendanceSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "HrEmployee", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    date: { type: Date, required: true, index: true },
    clockIn: { type: Date },
    clockOut: { type: Date },
    status: {
      type: String,
      enum: ["present", "absent", "late", "half_day", "remote", "on_leave"],
      default: "absent",
    },
    lateMinutes: { type: Number, min: 0, default: 0 },
    overtimeMinutes: { type: Number, min: 0, default: 0 },
    notes: { type: String, default: "" },
  },
  { timestamps: true },
);

hrAttendanceSchema.index({ workspaceId: 1, userId: 1, date: 1 }, { unique: true });
hrAttendanceSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrAttendance = mongoose.model("HrAttendance", hrAttendanceSchema);
