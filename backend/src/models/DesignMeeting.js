import mongoose from "mongoose";

const designMeetingSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignProject", index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    visibility: { type: String, enum: ["internal", "team", "client"], default: "team" },
    permissions: {
      canView: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      canEdit: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    agenda: { type: String, default: "" },
    startAt: { type: Date, required: true },
    endAt: { type: Date },
    location: { type: String, default: "" },
    meetingUrl: { type: String, default: "" },
    attendees: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

export const DesignMeeting = mongoose.model("DesignMeeting", designMeetingSchema);
