/* Quick end-to-end smoke test for Step 1 endpoints. */
const API = "http://localhost:5000";
const tag = Date.now();
const email = `sara_${tag}@acme.com`;
const password = "supersecret123";

function logStep(name, status, body) {
  const ok = status >= 200 && status < 300;
  console.log(`${ok ? "[ok]" : "[FAIL]"} ${name} -> ${status}`);
  if (!ok) console.log("  body:", body);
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

(async () => {
  let r;

  r = await http("GET", "/api/health");
  logStep("GET /api/health", r.status, r.json);

  // --- Register (creates tenant + admin) ---
  r = await http("POST", "/api/auth/register", {
    body: {
      name: "Sara Bensalem",
      email,
      password,
      companyName: `Acme ${tag}`,
      sector: "engineering",
    },
  });
  logStep("POST /api/auth/register", r.status, r.json);
  const token = r.json?.token;
  if (!token) { console.error("no token, aborting"); return; }

  // --- Register again with same email (should 409) ---
  r = await http("POST", "/api/auth/register", {
    body: {
      name: "Dup",
      email,
      password,
      companyName: `Other ${tag}`,
      sector: "design",
    },
  });
  console.log(`[expect 409] POST /api/auth/register (dup email) -> ${r.status}`, r.json?.error?.message);

  // --- Register with missing fields ---
  r = await http("POST", "/api/auth/register", { body: { email: "x@y.z" } });
  console.log(`[expect 400] POST /api/auth/register (missing) -> ${r.status}`, r.json?.error?.message, r.json?.error?.details);

  // --- Register with bad sector ---
  r = await http("POST", "/api/auth/register", {
    body: { name: "n", email: `bad_${tag}@acme.com`, password, companyName: "x", sector: "invalid" },
  });
  console.log(`[expect 400] POST /api/auth/register (bad sector) -> ${r.status}`, r.json?.error?.message);

  // --- Register with short password ---
  r = await http("POST", "/api/auth/register", {
    body: { name: "n", email: `short_${tag}@acme.com`, password: "abc", companyName: "x", sector: "engineering" },
  });
  console.log(`[expect 400] POST /api/auth/register (short pwd) -> ${r.status}`, r.json?.error?.message);

  // --- Login wrong password ---
  r = await http("POST", "/api/auth/login", { body: { email, password: "wrong" } });
  console.log(`[expect 401] POST /api/auth/login (wrong pwd) -> ${r.status}`, r.json?.error?.message);

  // --- Login OK ---
  r = await http("POST", "/api/auth/login", { body: { email, password } });
  logStep("POST /api/auth/login", r.status, r.json);

  // --- /me without token ---
  r = await http("GET", "/api/auth/me");
  console.log(`[expect 401] GET /api/auth/me (no token) -> ${r.status}`, r.json?.error?.message);

  // --- /me with bad token ---
  r = await http("GET", "/api/auth/me", { token: "garbage.token.value" });
  console.log(`[expect 401] GET /api/auth/me (bad token) -> ${r.status}`, r.json?.error?.message);

  // --- /me OK ---
  r = await http("GET", "/api/auth/me", { token });
  logStep("GET /api/auth/me", r.status, r.json);

  // --- /tenant/current OK ---
  r = await http("GET", "/api/tenant/current", { token });
  logStep("GET /api/tenant/current", r.status, r.json);

  // --- /tenant/create as Admin (should 403) ---
  r = await http("POST", "/api/tenant/create", { token, body: { companyName: "Nope", sector: "engineering" } });
  console.log(`[expect 403] POST /api/tenant/create (admin) -> ${r.status}`, r.json?.error?.message);

  // --- /logout ---
  r = await http("POST", "/api/auth/logout", { token });
  logStep("POST /api/auth/logout", r.status, r.json);

  // --- 404 ---
  r = await http("GET", "/api/does-not-exist");
  console.log(`[expect 404] -> ${r.status}`, r.json?.error?.message);

  console.log("\n--- smoke test done ---");
})().catch((e) => { console.error(e); process.exitCode = 1; });
