/**
 * Keep only teacher, student, and department head (manager) in education tenants.
 * Removes other workspace memberships, parent links, and orphan users.
 *
 * Usage: node scripts/prune-education-users.mjs [--dry-run] [--tenant "Sector Education"]
 */
import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const KEEP_ROLES = new Set(["teacher", "student", "manager"]);
const DRY_RUN = process.argv.includes("--dry-run");
const tenantFilter = (() => {
  const i = process.argv.indexOf("--tenant");
  return i >= 0 ? process.argv[i + 1] : null;
})();

const MONGO_URI =
  process.env.MONGODB_URI?.trim() ||
  process.env.MONGO_URI?.trim() ||
  "mongodb://localhost:27017/SDF";

async function main() {
  await mongoose.connect(MONGO_URI);
  const db = mongoose.connection.db;

  const tenantQuery = { sector: "education" };
  if (tenantFilter) {
    tenantQuery.companyName = new RegExp(tenantFilter.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  }

  const tenants = await db.collection("tenants").find(tenantQuery).toArray();
  if (!tenants.length) {
    console.log("No education tenants matched.", tenantQuery);
    await mongoose.disconnect();
    return;
  }

  for (const tenant of tenants) {
    const tenantId = tenant._id;
    console.log(`\n=== ${tenant.companyName} (${tenantId}) ===`);

    const allAccess = await db
      .collection("userworkspaceaccesses")
      .find({ tenantId })
      .toArray();

    const toRemove = allAccess.filter((a) => !KEEP_ROLES.has(a.workspaceRole));
    const toKeep = allAccess.filter((a) => KEEP_ROLES.has(a.workspaceRole));

    console.log(`Memberships: ${allAccess.length} total, keep ${toKeep.length}, remove ${toRemove.length}`);
    for (const a of toRemove) {
      const user = await db.collection("users").findOne({ _id: a.userId });
      console.log(
        `  - remove ${user?.email ?? a.userId}: role=${a.workspaceRole} workspace=${a.workspaceId}`
      );
    }

    const removeUserIds = [...new Set(toRemove.map((a) => a.userId.toString()))];

    if (!DRY_RUN && toRemove.length) {
      await db.collection("userworkspaceaccesses").deleteMany({
        _id: { $in: toRemove.map((a) => a._id) },
      });
    }

    // Parent links for removed viewer/parent users or any parent in tenant
    const parentRels = await db.collection("parentstudentrelations").find({ tenantId }).toArray();
    const relsToDrop = parentRels.filter(
      (r) =>
        removeUserIds.includes(String(r.parentUserId)) ||
        removeUserIds.includes(String(r.studentUserId))
    );
    console.log(`Parent links: remove ${relsToDrop.length} of ${parentRels.length}`);
    if (!DRY_RUN && relsToDrop.length) {
      await db.collection("parentstudentrelations").deleteMany({
        _id: { $in: relsToDrop.map((r) => r._id) },
      });
    }

    // Delete users with no remaining access in this tenant (except tenant owner)
    for (const uid of removeUserIds) {
      const remaining = await db.collection("userworkspaceaccesses").countDocuments({
        tenantId,
        userId: new mongoose.Types.ObjectId(uid),
      });
      if (remaining > 0) continue;

      const oid = new mongoose.Types.ObjectId(uid);
      if (String(tenant.ownerId) === uid) {
        console.log(`  skip delete user (tenant owner): ${uid}`);
        continue;
      }

      const user = await db.collection("users").findOne({ _id: oid, tenantId });
      if (!user) continue;

      console.log(`  delete user: ${user.email} (${user.name})`);
      if (!DRY_RUN) {
        await db.collection("users").deleteOne({ _id: oid });
        await db.collection("invitations").deleteMany({ tenantId, email: user.email });
      }
    }

    // Pending invites for non-allowed roles
    const invites = await db.collection("invitations").find({ tenantId }).toArray();
    const badInvites = invites.filter((inv) => {
      const assignments = inv.workspaceAssignments ?? [];
      return assignments.some((wa) => wa.workspaceRole && !KEEP_ROLES.has(wa.workspaceRole));
    });
    console.log(`Invitations to revoke: ${badInvites.length}`);
    if (!DRY_RUN && badInvites.length) {
      await db.collection("invitations").deleteMany({
        _id: { $in: badInvites.map((i) => i._id) },
      });
    }
  }

  console.log(DRY_RUN ? "\n(dry run — no changes written)" : "\nDone.");
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
