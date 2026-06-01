import mongoose from "mongoose";
import { startupToJSON } from "../utils/startupJson.js";

const startupDocumentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "StartupProject", index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    docType: {
      type: String,
      enum: ["technical", "product", "investor", "pitch", "spec"],
      default: "product",
    },
    content: { type: String, default: "", maxlength: 100000 },
    fileUrl: { type: String, default: "" },
    investorVisible: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

startupDocumentSchema.index({ workspaceId: 1, docType: 1 });
startupDocumentSchema.set("toJSON", { virtuals: true, versionKey: false, transform: startupToJSON });

export const StartupDocument = mongoose.model("StartupDocument", startupDocumentSchema);
