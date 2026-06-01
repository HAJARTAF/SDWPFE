import mongoose from "mongoose";

const designMarketingReportSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign" },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    kind: {
      type: String,
      enum: [
        "performance",
        "roi",
        "engagement",
        "budget",
        "audience",
        "strategy",
        "financial",
        "social_performance",
        "branding",
        "campaign",
        "other",
      ],
      default: "performance",
    },
    source: { type: String, enum: ["manual", "auto"], default: "manual" },
    dateFrom: { type: Date },
    dateTo: { type: Date },
    sections: { type: mongoose.Schema.Types.Mixed, default: null },
    fileName: { type: String, default: "" },
    fileUrl: { type: String, default: "" },
    mimeType: { type: String, default: "application/pdf" },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designMarketingReportSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignMarketingReport = mongoose.model("DesignMarketingReport", designMarketingReportSchema);
