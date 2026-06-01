import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const criteriaSchema = new mongoose.Schema(
  {
    productivity: { type: Number, min: 0, max: 5, default: 0 },
    communication: { type: Number, min: 0, max: 5, default: 0 },
    teamwork: { type: Number, min: 0, max: 5, default: 0 },
    punctuality: { type: Number, min: 0, max: 5, default: 0 },
    leadership: { type: Number, min: 0, max: 5, default: 0 },
    creativity: { type: Number, min: 0, max: 5, default: 0 },
    discipline: { type: Number, min: 0, max: 5, default: 0 },
  },
  { _id: false },
);

const hrEvaluationSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "HrEmployee", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    period: { type: String, trim: true, default: "" },
    criteria: { type: criteriaSchema, default: () => ({}) },
    overallScore: { type: Number, min: 0, max: 100 },
    comments: { type: String, default: "", maxlength: 8000 },
    goals: { type: String, default: "", maxlength: 4000 },
    evaluatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    evaluatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

hrEvaluationSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrEvaluation = mongoose.model("HrEvaluation", hrEvaluationSchema);
