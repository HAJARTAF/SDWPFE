import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrCandidateSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    recruitmentId: { type: mongoose.Schema.Types.ObjectId, ref: "HrRecruitment", required: true, index: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, default: "" },
    stage: {
      type: String,
      enum: ["applied", "reviewing", "interview", "final_review", "accepted", "rejected"],
      default: "applied",
    },
    notes: { type: String, default: "", maxlength: 8000 },
    coverLetter: { type: String, default: "", maxlength: 8000 },
    interviewAt: { type: Date },
    resumeUrl: { type: String, default: "" },
  },
  { timestamps: true },
);

hrCandidateSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrCandidate = mongoose.model("HrCandidate", hrCandidateSchema);
