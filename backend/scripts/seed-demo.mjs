/**
 * Seed demo tenants for every active sector (education, design, startup, hr, custom).
 * Idempotent: safe to run multiple times (skips existing emails).
 *
 * Usage (from repo root):
 *   npm run db:up
 *   npm run seed
 */
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../.env") });

import { connectDB, disconnectDB } from "../src/config/db.js";
import { Tenant } from "../src/models/Tenant.js";
import { User } from "../src/models/User.js";
import { Workspace } from "../src/models/Workspace.js";
import { UserWorkspaceAccess } from "../src/models/UserWorkspaceAccess.js";
import { Conversation } from "../src/models/Conversation.js";
import { ROLES } from "../src/utils/roles.js";
import { WORKSPACE_ROLES, DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE } from "../src/utils/permissions.js";
import { getSectorDashboardVisibility } from "../src/utils/sectorDashboard.js";
import { ensurePersonalWorkspace } from "../src/services/personalWorkspaceService.js";
import { ensureCustomProductivitySeed } from "../src/services/customProductivityService.js";
import { ensureStartupWorkspaceSeed } from "../src/services/startupWorkspaceSeed.js";
import { ensureDesignFoundationSeed } from "../src/services/designFoundation/seed.js";
import { ensureHrWorkspaceSeed } from "../src/services/hrWorkspaceSeed.js";

const DEMO_PASSWORD = "Demo12345!";

const SECTOR_DEMOS = [
  {
    sector: "education",
    companyName: "SDW Demo School",
    email: "demo.education@sdw.test",
    name: "Demo Education Admin",
  },
  {
    sector: "design",
    companyName: "SDW Demo Studio",
    email: "demo.design@sdw.test",
    name: "Demo Design Admin",
  },
  {
    sector: "startup",
    companyName: "SDW Demo Startup",
    email: "demo.startup@sdw.test",
    name: "Demo Startup Admin",
  },
  {
    sector: "hr",
    companyName: "SDW Demo HR",
    email: "demo.hr@sdw.test",
    name: "Demo HR Admin",
  },
  {
    sector: "custom",
    companyName: "SDW Demo Team",
    email: "demo.custom@sdw.test",
    name: "Demo Custom Admin",
  },
];

async function findOrCreateTenantBootstrap({ sector, companyName, adminEmail, adminName }) {
  let user = await User.findOne({ email: adminEmail });
  if (user) {
    const tenant = await Tenant.findById(user.tenantId);
    const hubAccess = await UserWorkspaceAccess.findOne({
      tenantId: tenant._id,
      userId: user._id,
      workspaceRole: WORKSPACE_ROLES.OWNER,
    });
    const hub = hubAccess
      ? await Workspace.findById(hubAccess.workspaceId)
      : await Workspace.findOne({ tenantId: tenant._id, parentWorkspaceId: null });
    return { tenant, user, hub, created: false };
  }

  const tenant = await Tenant.create({ companyName, sector });
  user = await User.create({
    name: adminName,
    email: adminEmail,
    password: DEMO_PASSWORD,
    role: ROLES.ADMIN,
    tenantId: tenant._id,
  });
  tenant.ownerId = user._id;
  await tenant.save();

  const hub = await Workspace.create({
    tenantId: tenant._id,
    name: companyName,
    description: `Demo ${sector} organisation workspace`,
    type: "department",
    createdBy: user._id,
  });

  await UserWorkspaceAccess.create({
    tenantId: tenant._id,
    userId: user._id,
    workspaceId: hub._id,
    workspaceRole: WORKSPACE_ROLES.OWNER,
    permissions: DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[WORKSPACE_ROLES.OWNER],
    dashboardVisibility: getSectorDashboardVisibility(sector, WORKSPACE_ROLES.OWNER),
    invitedBy: user._id,
  });

  await Conversation.create({
    tenantId: tenant._id,
    workspaceId: hub._id,
    type: "workspace",
    channelKind: "general",
    name: hub.name,
    participants: [user._id],
    createdBy: user._id,
  });

  await ensurePersonalWorkspace(user, tenant);

  return { tenant, user, hub, created: true };
}

async function ensureWorkspaceMember({
  tenant,
  admin,
  email,
  name,
  workspaceId,
  workspaceRole,
  sector,
  teachingCourses,
}) {
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name,
      email,
      password: DEMO_PASSWORD,
      role: ROLES.CONTRIBUTOR,
      tenantId: tenant._id,
    });
  }

  const existing = await UserWorkspaceAccess.findOne({
    tenantId: tenant._id,
    userId: user._id,
    workspaceId,
  });

  if (!existing) {
    await UserWorkspaceAccess.create({
      tenantId: tenant._id,
      userId: user._id,
      workspaceId,
      workspaceRole,
      permissions:
        DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[workspaceRole] ??
        DEFAULT_PERMISSIONS_BY_WORKSPACE_ROLE[WORKSPACE_ROLES.MEMBER],
      dashboardVisibility: getSectorDashboardVisibility(sector, workspaceRole),
      teachingCourses: teachingCourses ?? [],
      invitedBy: admin._id,
    });
  } else if (teachingCourses?.length) {
    existing.teachingCourses = teachingCourses;
    await existing.save();
  }

  return user;
}

async function seedEducation({ tenant, hub, admin }) {
  let gradeWs = await Workspace.findOne({
    tenantId: tenant._id,
    parentWorkspaceId: hub._id,
    name: "Grade 10",
  });
  if (!gradeWs) {
    gradeWs = await Workspace.create({
      tenantId: tenant._id,
      name: "Grade 10",
      type: "grade",
      parentWorkspaceId: hub._id,
      createdBy: admin._id,
    });
  }

  let classWs = await Workspace.findOne({
    tenantId: tenant._id,
    parentWorkspaceId: gradeWs._id,
    name: "Class 10A",
  });
  if (!classWs) {
    classWs = await Workspace.create({
      tenantId: tenant._id,
      name: "Class 10A",
      type: "class",
      parentWorkspaceId: gradeWs._id,
      createdBy: admin._id,
    });
  }

  const teacher = await ensureWorkspaceMember({
    tenant,
    admin,
    email: "demo.teacher@sdw.test",
    name: "Demo Teacher",
    workspaceId: classWs._id,
    workspaceRole: WORKSPACE_ROLES.TEACHER,
    sector: "education",
    teachingCourses: ["Mathematics"],
  });

  await ensureWorkspaceMember({
    tenant,
    admin,
    email: "demo.student@sdw.test",
    name: "Demo Student",
    workspaceId: classWs._id,
    workspaceRole: WORKSPACE_ROLES.STUDENT,
    sector: "education",
  });


  return {
    hubWorkspaceId: String(hub._id),
    classWorkspaceId: String(classWs._id),
    teacherEmail: "demo.teacher@sdw.test",
    studentEmail: "demo.student@sdw.test",
  };
}

async function seedSectorData(sector, tenant, hub, user) {
  const ctx = { tenantId: tenant._id, workspaceId: hub._id, userId: user._id };
  switch (sector) {
    case "custom":
      await ensureCustomProductivitySeed(ctx);
      return { workspaceId: String(hub._id) };
    case "startup":
      await ensureStartupWorkspaceSeed(ctx);
      return { workspaceId: String(hub._id) };
    case "design":
      await ensureDesignFoundationSeed(ctx);
      return { workspaceId: String(hub._id) };
    case "hr":
      await ensureHrWorkspaceSeed({ tenantId: tenant._id, workspaceId: hub._id });
      return { workspaceId: String(hub._id) };
    case "education":
      return seedEducation({ tenant, hub, admin: user });
    default:
      return { workspaceId: String(hub._id) };
  }
}

async function main() {
  await connectDB();
  console.log("\n=== SDW Demo seed (all sectors) ===\n");

  const summary = [];

  for (const def of SECTOR_DEMOS) {
    const { tenant, user, hub, created } = await findOrCreateTenantBootstrap({
      sector: def.sector,
      companyName: def.companyName,
      adminEmail: def.email,
      adminName: def.name,
    });
    const meta = await seedSectorData(def.sector, tenant, hub, user);
    summary.push({
      sector: def.sector,
      email: def.email,
      workspaceId: meta.classWorkspaceId ?? meta.workspaceId,
      hubWorkspaceId: meta.hubWorkspaceId ?? String(hub._id),
      teacherEmail: meta.teacherEmail,
      studentEmail: meta.studentEmail,
      created,
    });
    console.log(
      `${created ? "[created]" : "[exists]"} ${def.sector.padEnd(10)} ${def.email}  workspace=${meta.classWorkspaceId ?? meta.workspaceId}`
    );
  }

  console.log("\n--- Connexion (mot de passe pour tous les comptes) ---");
  console.log(`Password: ${DEMO_PASSWORD}\n`);

  console.log("Admin par secteur (dashboard: /dashboard/{sector}?ws={workspaceId}):");
  for (const row of summary) {
    console.log(`  ${row.sector}: ${row.email}`);
    console.log(`    ws=${row.workspaceId}`);
    console.log(`    URL: http://localhost:8080/dashboard/${row.sector}?ws=${row.workspaceId}`);
  }

  const edu = summary.find((s) => s.sector === "education");
  if (edu) {
    console.log("\nEducation (rôles additionnels, même mot de passe):");
    console.log(`  Teacher: ${edu.teacherEmail}  → class ws=${edu.workspaceId}`);
    console.log(`  Student: ${edu.studentEmail}  → class ws=${edu.workspaceId}`);
    console.log(`  Admin:   ${edu.email}         → hub  ws=${edu.hubWorkspaceId}`);
  }

  console.log("\nÉtapes suivantes:");
  console.log("  1. Terminal 1: npm run dev:api   (port 5000)");
  console.log("  2. Terminal 2: npm run dev:web   (port 8080)");
  console.log("  3. npm run verify                (test API ↔ DB)\n");

  await disconnectDB();
}

main().catch((err) => {
  console.error("[seed] failed:", err);
  process.exit(1);
});
