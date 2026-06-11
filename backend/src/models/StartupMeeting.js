import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const actionItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    assigneeId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    dueDate: { type: Date },
    done: { type: Boolean, default: false },
  },
  { _id: true }
);

const startupMeetingSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupProject", index: true },
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupTeam", index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    meetingType: { type: String, enum: ["online", "physical"], default: "online" },
    meetingLink: { type: String, default: "", trim: true, maxlength: 500 },
    scheduledAt: { type: Date },
    durationMinutes: { type: Number, default: 60, min: 15, max: 480 },
    location: { type: String, default: "", trim: true, maxlength: 200 },
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    agenda: { type: String, default: "", maxlength: 8000 },
    decisions: { type: String, default: "", maxlength: 8000 },
    actionItems: [actionItemSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

startupMeetingSchema.index({ workspaceId: 1, scheduledAt: -1 });
startupMeetingSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupMeeting = mongoose.model("StartupMeeting", startupMeetingSchema);
