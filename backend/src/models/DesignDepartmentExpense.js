import mongoose from "mongoose";

/** Department-level expense (departments spend; marketing tracks — does not change total budget). */
const designDepartmentExpenseSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    campaignId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignCampaign", required: true, index: true },
    departmentKey: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    description: { type: String, default: "" },
    source: { type: String, enum: ["manual", "spending_record", "sync"], default: "manual" },
    spendingRecordId: { type: mongoose.Schema.Types.ObjectId, ref: "DesignSpendingRecord" },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    expenseDate: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

designDepartmentExpenseSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
  transform: (_d, ret) => {
    ret.id = ret._id;
    delete ret._id;
  },
});

export const DesignDepartmentExpense = mongoose.model("DesignDepartmentExpense", designDepartmentExpenseSchema);
