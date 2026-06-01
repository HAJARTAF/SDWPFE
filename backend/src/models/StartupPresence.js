import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const startupPresenceSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: { type: String, enum: ["online", "offline", "away"], default: "offline" },
    lastSeenAt: { type: Date, default: Date.now },
    socketId: { type: String, default: "" },
  },
  { timestamps: true }
);

startupPresenceSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });
startupPresenceSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupPresence = mongoose.model("StartupPresence", startupPresenceSchema);
