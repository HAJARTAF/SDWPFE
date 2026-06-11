import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const payrollLineSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "HrEmployee", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    employeeName: { type: String, default: "" },
    baseSalary: { type: Number, min: 0, default: 0 },
    bonus: { type: Number, min: 0, default: 0 },
    deductions: { type: Number, min: 0, default: 0 },
    overtime: { type: Number, min: 0, default: 0 },
    taxes: { type: Number, min: 0, default: 0 },
    netPay: { type: Number, min: 0, default: 0 },
    paidAt: { type: Date },
    status: { type: String, enum: ["draft", "pending", "generated", "paid"], default: "pending" },
  },
  { _id: true },
);

const hrPayrollSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    period: { type: String, required: true, trim: true },
    status: { type: String, enum: ["draft", "generated", "paid"], default: "draft" },
    lines: [payrollLineSchema],
    totalAmount: { type: Number, min: 0, default: 0 },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    generatedAt: { type: Date },
    paidAt: { type: Date },
  },
  { timestamps: true },
);

hrPayrollSchema.index({ workspaceId: 1, period: 1 }, { unique: true });
hrPayrollSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrPayroll = mongoose.model("HrPayroll", hrPayrollSchema);
