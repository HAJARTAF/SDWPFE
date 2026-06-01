import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrAnnouncementSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    body: { type: String, default: "", maxlength: 16000 },
    category: {
      type: String,
      enum: ["general", "meeting", "event", "policy", "holiday"],
      default: "general",
    },
    publishedAt: { type: Date, default: Date.now },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    pinned: { type: Boolean, default: false },
  },
  { timestamps: true },
);

hrAnnouncementSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrAnnouncement = mongoose.model("HrAnnouncement", hrAnnouncementSchema);
