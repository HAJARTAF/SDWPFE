/**
 * Verifies MongoDB + API + sector endpoints are wired (front ↔ back ↔ DB).
 *
 * Prerequisites: API running on PORT (default 5000), seed run at least once.
 *
 *   npm run dev:api
 *   npm run seed
 *   npm run verify
 */
const API = process.env.API_URL || "http://localhost:5000";
const PASSWORD = "Demo12345!";

const SECTOR_ACCOUNTS = [
  { sector: "education", email: "demo.education@sdw.test", hubPath: "/hub", prefix: "admin" },
  { sector: "design", email: "demo.design@sdw.test", hubPath: "/projects", prefix: "design" },
  { sector: "startup", email: "demo.startup@sdw.test", hubPath: "/hub", prefix: "startup" },
  { sector: "hr", email: "demo.hr@sdw.test", hubPath: "/hub", prefix: "hr" },
  { sector: "custom", email: "demo.custom@sdw.test", hubPath: "/hub", prefix: "custom" },
];

async function http(method, path, { body, token } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  const text = await res.text();
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
  }
  return { status: res.status, json };
}

function ok(status) {
  return status >= 200 && status < 300;
}

/** workspaces API returns { workspaces: [{ workspace, access, membership }] } */
function pickHubWorkspaceId(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const hub =
    entries.find((e) => {
      const w = e?.workspace ?? e;
      return w && (w.parentWorkspaceId == null || w.type === "department");
    }) ?? entries[0];
  const w = hub?.workspace ?? hub;
  return w?.id ?? w?._id ?? null;
}

async function main() {
  console.log(`\n=== SDW connectivity verify (${API}) ===\n`);

  let failed = 0;

  const health = await http("GET", "/api/health");
  if (ok(health.status)) {
    console.log(`[ok] GET /api/health → ${health.status}`);
  } else {
    console.log(`[FAIL] GET /api/health → ${health.status}`);
    console.log("       Start API: npm run dev:api");
    failed += 1;
  }

  for (const account of SECTOR_ACCOUNTS) {
    const login = await http("POST", "/api/auth/login", {
      body: { email: account.email, password: PASSWORD },
    });
    if (!ok(login.status) || !login.json?.token) {
      console.log(`[FAIL] login ${account.sector} (${account.email}) → ${login.status}`);
      console.log("       Run: npm run seed");
      failed += 1;
      continue;
    }
    const token = login.json.token;

    const me = await http("GET", "/api/auth/me", { token });
    if (!ok(me.status)) {
      console.log(`[FAIL] ${account.sector} GET /api/auth/me → ${me.status}`);
      failed += 1;
      continue;
    }

    const workspaces = await http("GET", "/api/users/me/workspaces", { token });
    const list = workspaces.json?.workspaces ?? [];
    const wsId = pickHubWorkspaceId(list);
    if (!wsId) {
      console.log(`[FAIL] ${account.sector} no workspace in /api/users/me/workspaces`);
      failed += 1;
      continue;
    }

    const sectorUrl = `/api/workspaces/${wsId}/${account.prefix}${account.hubPath}`;
    const sectorRes = await http("GET", sectorUrl, { token });
    if (ok(sectorRes.status)) {
      console.log(`[ok] ${account.sector.padEnd(10)} login + ${account.prefix}${account.hubPath} → ${sectorRes.status}`);
    } else {
      console.log(`[FAIL] ${account.sector} GET ${sectorUrl} → ${sectorRes.status}`);
      if (sectorRes.json?.error) console.log("       ", sectorRes.json.error.message);
      failed += 1;
    }
  }

  console.log();
  if (failed === 0) {
    console.log("All checks passed. Frontend: npm run dev:web → http://localhost:8080/login\n");
    process.exit(0);
  } else {
    console.log(`${failed} check(s) failed.\n`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[verify] error:", err.message);
  process.exit(1);
});
