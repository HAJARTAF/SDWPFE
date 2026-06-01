/**
 * End-to-end smoke test for the multi-tenant platform flow:
 *   1. Admin registers tenant
 *   2. Admin creates a workspace + sub-workspace
 *   3. Admin invites a user (as Teacher)
 *   4. Invited user accepts and logs in
 *   5. Invited user lists their workspaces
 *   6. Invited user posts a message in the workspace chat
 *   7. Tenant admin removes the user
 *
 * Run while the backend is up: `node scripts/smoke-platform.mjs`
 */
const API = "http://localhost:5000";
const tag = Date.now();

const adminEmail = `boss_${tag}@acme.com`;
const adminPassword = "supersecret123";

const inviteeEmail = `alice_${tag}@acme.com`;
const inviteePassword = "alicepwd123";

let pass = 0, fail = 0;

function logStep(name, ok, extra) {
  console.log(`${ok ? "[ok  ]" : "[FAIL]"} ${name}`, extra ?? "");
  if (ok) pass++; else fail++;
}

async function http(method, path, { body, token } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
}

function expect(cond, label, ctx) {
  if (cond) { pass++; console.log(`[ok  ] ${label}`); }
  else { fail++; console.log(`[FAIL] ${label}`, ctx ?? ""); }
}

(async () => {
  // --- 0. Health ---
  let r = await http("GET", "/api/health");
  logStep("health", r.status === 200, r.status);

  // --- 1. Admin registers (creates tenant + Admin user) ---
  r = await http("POST", "/api/auth/register", {
    body: {
      name: "Boss",
      email: adminEmail,
      password: adminPassword,
      companyName: `Acme U-${tag}`,
      sector: "education",
    },
  });
  expect(r.status === 201 && r.json?.token, "register tenant + admin", r.json);
  const adminToken = r.json.token;
  const tenantId = r.json.tenant.id;

  // --- 2a. Admin creates top-level workspace (department) ---
  r = await http("POST", "/api/workspaces", {
    token: adminToken,
    body: { name: "Computer Science", type: "department", description: "CS dept" },
  });
  expect(r.status === 201 && r.json?.workspace?.id, "create top-level workspace", r.json);
  const csId = r.json.workspace.id;

  // --- 2b. Admin creates sub-workspace (class under CS) ---
  r = await http("POST", "/api/workspaces", {
    token: adminToken,
    body: {
      name: "CS-101 — 1st Year",
      type: "class",
      parentWorkspaceId: csId,
      schedule: [{ day: "mon", startTime: "08:00", endTime: "10:00", subject: "Intro to Programming" }],
    },
  });
  expect(r.status === 201 && r.json?.workspace?.id, "create sub-workspace (class)", r.json);
  const classId = r.json.workspace.id;

  // --- 2c. List workspaces — admin sees both ---
  r = await http("GET", "/api/workspaces", { token: adminToken });
  expect(
    r.status === 200 && r.json.workspaces.length >= 2,
    `admin lists workspaces (got ${r.json?.workspaces?.length})`,
    r.json
  );

  // --- 3. Admin invites a Teacher to the class ---
  r = await http("POST", "/api/invitations", {
    token: adminToken,
    body: {
      email: inviteeEmail,
      name: "Alice T.",
      role: "Contributor",
      workspaceAccess: [{ workspaceId: classId, workspaceRole: "teacher" }],
    },
  });
  expect(r.status === 201 && r.json?.invitation?.token, "create invitation", r.json);
  const inviteToken = r.json.invitation.token;
  const inviteAcceptUrl = r.json.invitation.acceptUrl;
  console.log("        accept URL:", inviteAcceptUrl);

  // --- 3b. Public lookup of invitation by token ---
  r = await http("GET", `/api/invitations/by-token/${inviteToken}`);
  expect(
    r.status === 200 &&
      r.json?.invitation?.email === inviteeEmail &&
      r.json?.invitation?.tenant?.companyName?.includes("Acme U-"),
    "public invitation lookup",
    r.json
  );

  // --- 4. Invitee accepts ---
  r = await http("POST", "/api/invitations/accept", {
    body: { token: inviteToken, password: inviteePassword },
  });
  expect(r.status === 201 && r.json?.token, "accept invitation", r.json);
  const aliceToken = r.json.token;
  const aliceId = r.json.user.id;
  expect(r.json?.user?.tenantId === tenantId, "alice's tenantId matches admin's");

  // --- 4b. Second accept with same token should fail (already accepted) ---
  r = await http("POST", "/api/invitations/accept", {
    body: { token: inviteToken, password: inviteePassword },
  });
  expect(r.status === 400, "second accept rejected (invitation is accepted)", r.json);

  // --- 5. Alice lists her workspaces — should see ONLY the class ---
  r = await http("GET", "/api/users/me/workspaces", { token: aliceToken });
  expect(
    r.status === 200 &&
      r.json.workspaces.length === 1 &&
      r.json.workspaces[0].workspace.id === classId &&
      r.json.workspaces[0].access.workspaceRole === "teacher",
    `alice sees 1 workspace as teacher (got ${r.json?.workspaces?.length})`,
    r.json
  );

  // --- 5b. Alice tries to fetch the CS department — should 403 ---
  r = await http("GET", `/api/workspaces/${csId}`, { token: aliceToken });
  expect(r.status === 403, "alice forbidden from non-member workspace", r.json);

  // --- 6. Alice posts to the class workspace chat ---
  r = await http("GET", `/api/conversations/workspace/${classId}`, { token: aliceToken });
  expect(r.status === 200 && r.json?.conversation?.id, "fetch workspace chat", r.json);
  const convId = r.json.conversation.id;

  r = await http("POST", `/api/conversations/${convId}/messages`, {
    token: aliceToken,
    body: { content: "Hello class! 👋" },
  });
  expect(r.status === 201 && r.json?.message?.id, "alice sends message", r.json);

  // --- 6b. Admin reads alice's message ---
  r = await http("GET", `/api/conversations/${convId}/messages`, { token: adminToken });
  expect(
    r.status === 200 &&
      r.json.messages.length >= 1 &&
      r.json.messages[0].content?.includes("Hello"),
    `admin sees ${r.json?.messages?.length} message(s) in workspace chat`,
    r.json
  );

  // --- 7. Self-registration should NOT bypass invitation (uses register endpoint) ---
  //       This still succeeds as a NEW tenant — register is documented as tenant-bootstrap.
  //       The invitation-only rule is enforced by NOT having any other public sign-up route.
  r = await http("POST", "/api/auth/login", {
    body: { email: inviteeEmail, password: inviteePassword },
  });
  expect(r.status === 200, "alice can log in via main login page", r.json);

  // --- 8. Admin removes alice from tenant ---
  r = await http("DELETE", `/api/users/${aliceId}`, { token: adminToken });
  expect(r.status === 204, "admin removes alice", r.json);

  r = await http("GET", "/api/auth/me", { token: aliceToken });
  expect(r.status === 401, "alice's token now invalid (user deleted)", r.json);

  console.log(`\n--- ${pass} passed, ${fail} failed ---`);
  if (fail > 0) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exitCode = 1; });
