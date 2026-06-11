import mongoose from "mongoose";
import { hrToJSON } from "../utils/hrJson.js";

const hrDocumentSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "HrEmployee", index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    docType: {
      type: String,
      enum: [
        "contract",
        "id_card",
        "salary_slip",
        "salary_certificate",
        "hr_notice",
        "internal_policy",
        "certificate",
        "warning",
        "performance_review",
        "administrative",
        "other",
      ],
      default: "other",
    },
    destinationType: {
      type: String,
      enum: ["employee", "employees", "department", "company"],
      default: "employee",
    },
    destinationDepartmentId: { type: mongoose.Schema.Types.ObjectId, ref: "HrDepartment" },
    recipientUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    fileUrl: { type: String, default: "" },
    content: { type: String, default: "" },
    archived: { type: Boolean, default: false },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

hrDocumentSchema.set("toJSON", { virtuals: true, versionKey: false, transform: hrToJSON });

export const HrDocument = mongoose.model("HrDocument", hrDocumentSchema);
