import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const emergencyContactSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    relation: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const hrEmployeeSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "HrDepartment" },
    managerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    fullName: { type: String, required: true, trim: true, maxlength: 200 },
    email: { type: String, trim: true, lowercase: true, maxlength: 320 },
    phone: { type: String, trim: true, default: "" },
    address: { type: String, default: "", maxlength: 500 },
    position: { type: String, trim: true, default: "" },
    contractType: {
      type: String,
      enum: ["permanent", "fixed_term", "contractor", "intern", "part_time"],
      default: "permanent",
    },
    baseSalary: { type: Number, min: 0, default: 0 },
    /** Monthly bonus (primes) assigned by HR */
    monthlyBonus: { type: Number, min: 0, default: 0 },
    /** Monthly deductions (cuts / retenues) assigned by HR */
    monthlyDeductions: { type: Number, min: 0, default: 0 },
    currency: { type: String, trim: true, default: "USD", maxlength: 8 },
    paymentNotes: { type: String, default: "", maxlength: 2000 },
    hireDate: { type: Date },
    status: {
      type: String,
      enum: ["active", "suspended", "terminated", "on_leave"],
      default: "active",
    },
    archived: { type: Boolean, default: false, index: true },
    archivedAt: { type: Date },
    archivedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    photoUrl: { type: String, default: "" },
    emergencyContact: { type: emergencyContactSchema, default: () => ({}) },
    leaveBalance: {
      paidLeave: { type: Number, min: 0, default: 20 },
      sickLeave: { type: Number, min: 0, default: 10 },
    },
    performanceScore: { type: Number, min: 0, max: 100 },
    dateOfBirth: { type: Date },
  },
  { timestamps: true },
);

hrEmployeeSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });
hrEmployeeSchema.index({ workspaceId: 1, status: 1 });
hrEmployeeSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrEmployee = mongoose.model("HrEmployee", hrEmployeeSchema);
