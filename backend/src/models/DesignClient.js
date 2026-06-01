import mongoose from "mongoose";

const designClientSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    companyName: { type: String, required: true, trim: true, maxlength: 160 },
    logo: { type: String, default: "" },
    industry: { type: String, default: "" },
    website: { type: String, default: "" },
    emails: [{ type: String, trim: true }],
    phones: [{ type: String, trim: true }],
    billingAddress: { type: String, default: "" },
    country: { type: String, default: "" },
    timezone: { type: String, default: "" },
    notes: { type: String, default: "" },
    socialLinks: {
      linkedin: { type: String, default: "" },
      instagram: { type: String, default: "" },
      twitter: { type: String, default: "" },
    },
    contracts: [{ name: String, url: String, signedAt: Date }],
    status: { type: String, enum: ["active", "inactive", "archived"], default: "active" },
    primaryContactName: { type: String, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

designClientSchema.index({ workspaceId: 1, companyName: 1 });

designClientSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignClient = mongoose.model("DesignClient", designClientSchema);
