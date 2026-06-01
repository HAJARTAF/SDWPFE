/**
 * Tests d'intégration — étanchéité multi-tenant, RBAC et healthcheck.
 *
 * Exécution : npm test (depuis backend/)
 */
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-sector-sync-suite-integration";
process.env.PORT = "5099";
process.env.CLIENT_ORIGIN = "http://localhost:8080";

let mongoServer;
let app;
let User;
let Tenant;
let Workspace;
let signAuthToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongoServer.getUri();

  ({ createApp } = await import("../src/app.js"));
  ({ User } = await import("../src/models/User.js"));
  ({ Tenant } = await import("../src/models/Tenant.js"));
  ({ Workspace } = await import("../src/models/Workspace.js"));
  ({ signAuthToken } = await import("../src/services/tokenService.js"));

  await mongoose.connect(process.env.MONGO_URI);
  app = createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

/** Crée un tenant, un admin et un workspace pour les scénarios d'isolation. */
async function seedTenant(label) {
  const tenant = await Tenant.create({
    companyName: `Tenant ${label}`,
    sector: "education",
  });

  const user = await User.create({
    name: `Admin ${label}`,
    email: `${label.toLowerCase()}@tenant.test`,
    password: "Password123!",
    role: "Admin",
    tenantId: tenant._id,
  });

  const workspace = await Workspace.create({
    tenantId: tenant._id,
    name: `Workspace ${label}`,
    type: "team",
    createdBy: user._id,
  });

  const token = signAuthToken(user);

  return { tenant, user, workspace, token };
}

describe("Tenant isolation & security integration", () => {
  test("Test 1 : Protection des routes — requête anonyme sur /api/workspaces → 401", async () => {
    const res = await request(app).get("/api/workspaces");

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
    expect(res.body.error.message).toMatch(/auth/i);
  });

  test("Test 2 : Étanchéité multi-tenant — Tenant A ne peut pas accéder au workspace Tenant B → 404", async () => {
    const tenantA = await seedTenant("Alpha");
    const tenantB = await seedTenant("Beta");

    const res = await request(app)
      .get(`/api/workspaces/${tenantB.workspace._id}`)
      .set("Authorization", `Bearer ${tenantA.token}`);

    expect([403, 404]).toContain(res.status);
    expect(res.body.error).toBeDefined();
    expect(res.body.error.message).toMatch(/workspace not found|not a member/i);
  });

  test("Test 3 : Healthcheck — GET /api/health → 200 avec payload JSON valide", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      env: "test",
    });
    expect(typeof res.body.ts).toBe("string");
    expect(Number.isNaN(Date.parse(res.body.ts))).toBe(false);
  });
});
