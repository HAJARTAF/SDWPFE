import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrTaskSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "HrEmployee" },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, default: "" },
    taskType: {
      type: String,
      enum: ["document", "form", "meeting", "training", "signature", "other"],
      default: "other",
    },
    status: { type: String, enum: ["todo", "in_progress", "done", "cancelled"], default: "todo" },
    dueDate: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

hrTaskSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrTask = mongoose.model("HrTask", hrTaskSchema);
