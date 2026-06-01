/**
 * One-off: align startup Product Manager dashboardVisibility with sector defaults.
 * Run: node scripts/refresh-startup-pm-nav.js
 */
import mongoose from "mongoose";
import { getSectorDashboardVisibility } from "../src/utils/sectorDashboard.js";

const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/SDF";

await mongoose.connect(uri);
const db = mongoose.connection.db;

const tenants = await db.collection("tenants").find({ sector: "startup" }).project({ _id: 1 }).toArray();
const tenantIds = tenants.map((t) => t._id);
const vis = getSectorDashboardVisibility("startup", "manager");

const res = await db.collection("userworkspaceaccesses").updateMany(
  { tenantId: { $in: tenantIds }, workspaceRole: "manager" },
  { $set: { dashboardVisibility: vis } },
);

console.log("Startup tenants:", tenantIds.length);
console.log("Manager visibility:", vis);
console.log("Updated access rows:", res.modifiedCount);

await mongoose.disconnect();
