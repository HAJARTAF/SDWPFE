import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const startupDailyLogSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    logDate: { type: Date, required: true, index: true },
    completedWork: { type: String, default: "", maxlength: 8000 },
    blockers: { type: String, default: "", maxlength: 4000 },
    nextTasks: { type: String, default: "", maxlength: 4000 },
    technicalIssues: { type: String, default: "", maxlength: 4000 },
    workedHours: { type: Number, min: 0, max: 24, default: 0 },
  },
  { timestamps: true }
);

startupDailyLogSchema.index({ workspaceId: 1, userId: 1, logDate: -1 }, { unique: true });
startupDailyLogSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupDailyLog = mongoose.model("StartupDailyLog", startupDailyLogSchema);
