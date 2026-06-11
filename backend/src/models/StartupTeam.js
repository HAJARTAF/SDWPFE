import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const startupTeamSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: "", maxlength: 4000 },
    memberIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    projectIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "StartupProject" }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

startupTeamSchema.index({ workspaceId: 1, name: 1 });
startupTeamSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupTeam = mongoose.model("StartupTeam", startupTeamSchema);
