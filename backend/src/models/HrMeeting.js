import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrMeetingSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, default: "" },
    scheduledAt: { type: Date, required: true },
    durationMinutes: { type: Number, min: 15, default: 60 },
    location: { type: String, default: "" },
    attendeeUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

hrMeetingSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrMeeting = mongoose.model("HrMeeting", hrMeetingSchema);
