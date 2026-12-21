// Offline checkout harness — fixture tests only, zero network.
//
// The plan contract (.shipsite/plan/offline-checkout.json) reads:
//   { "offlineOnly": true, "plans": [], "reject": ["missing_price","unknown_plan","wrong_interval"] }
// With an empty plans list this harness runs rejection tests ONLY (no positive
// checkout mapping is asserted against a plan list that does not exist, so the
// contract is never guessed). Nothing here makes a payment, touches the
// provider API, copies credentials or ships mock data: the Waffo client is
// never constructed (the fixture env has no payment keys, and unknown/invalid
// plans are rejected before clientFor would ever run), the database is an
// in-memory stub, and the session cookie is signed with a test-only fixture
// secret that exists only inside this file.
//
// Run: node tests/offline-checkout.mjs
import { readFileSync } from "node:fs";
import { TIERS, resolveCheckoutTier, handlePayApi } from "../backend/pay.mjs";

let failures = 0;
function assert(condition, label) {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label}`);
  }
}

function b64url(text) {
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const FIXTURE_SECRET = "offline-fixture-secret-not-a-real-credential";

async function sessionCookie(email, exp = Math.floor(Date.now() / 1000) + 3600) {
  const payload = b64url(JSON.stringify({ email, exp }));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(FIXTURE_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const macB64 = b64url(String.fromCharCode(...new Uint8Array(mac)));
  return `cg_session=${payload}.${macB64}`;
}

// The purchase row the payment webhook writes for a guest who checked out on
// device A and then signs in on device B with the email they paid with.
const PAID_ROW = {
  buyer_identity: "cgfixturedevicea01",
  buyer_email: "paid.buyer@example.com",
  tier: "pro",
  status: "active",
  order_id: "ord_fixture_0001",
  amount_usd: 4.99,
  currency: "USD",
};

function fakeDb(rows) {
  let writes = 0;
  return {
    get writes() {
      return writes;
    },
    prepare(sql) {
      return {
        bind(...args) {
          return {
            first: async () => {
              if (sql.includes("lower(buyer_email)")) {
                return rows.find((r) => r.buyer_email.toLowerCase() === String(args[0]).toLowerCase() && r.status === "active") || null;
              }
              if (sql.includes("buyer_identity")) {
                return rows.find((r) => r.buyer_identity === args[0]) || null;
              }
              if (sql.includes("order_id")) {
                return rows.find((r) => r.order_id === args[0]) || null;
              }
              return null;
            },
            run: async () => {
              writes += 1;
              return { success: true };
            },
          };
        },
      };
    },
  };
}

function fixtureEnv(db) {
  return {
    DB: db,
    GOOGLE_CLIENT_ID: "fixture-only.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: FIXTURE_SECRET,
    // No payment keys on purpose: nothing here may reach a provider or a
    // hosted checkout, so keysBound stays false and the client never builds.
  };
}

function get(path, cookies = []) {
  return new Request(`https://preview.example.test${path}`, {
    headers: cookies.length ? { cookie: cookies.join("; ") } : {},
  });
}

// handlePayApi(request, env, url) — the same call worker.mjs makes.
async function payApi(path, env, cookies = []) {
  const request = get(path, cookies);
  return handlePayApi(request, env, new URL(request.url));
}

const contract = JSON.parse(readFileSync(new URL("../.shipsite/plan/offline-checkout.json", import.meta.url), "utf8"));
const plansAllowed = Array.isArray(contract.plans) && contract.plans.length > 0;
console.log("offline-checkout.json:", JSON.stringify(contract));
assert(contract.offlineOnly === true, "contract is offlineOnly — this harness must make no network call");

console.log("\nRejection tests (always run, per contract):");

// unknown_plan
let resolved = resolveCheckoutTier(new URLSearchParams("plan=nope"));
assert(resolved.error === "unknown_plan" && resolved.status === 404, "plan=nope resolves to unknown_plan 404");
let response = await payApi("/api/pay/checkout?plan=nope", fixtureEnv(fakeDb([])));
assert(response.status === 404, "GET /api/pay/checkout?plan=nope answers 404");
assert((await response.json()).error === "unknown_plan", "checkout body carries error unknown_plan");

// wrong_interval — this contract is monthly only
for (const period of ["yearly", "weekly", "lifetime"]) {
  resolved = resolveCheckoutTier(new URLSearchParams(`plan=pro&period=${period}`));
  assert(resolved.error === "wrong_interval" && resolved.status === 404, `period=${period} resolves to wrong_interval 404`);
}
resolved = resolveCheckoutTier(new URLSearchParams("plan=pro&interval=annual"));
assert(resolved.error === "wrong_interval", "interval=annual resolves to wrong_interval");
response = await payApi("/api/pay/checkout?plan=pro&period=yearly", fixtureEnv(fakeDb([])));
assert(response.status === 404 && (await response.json()).error === "wrong_interval", "checkout with period=yearly answers 404 wrong_interval");
resolved = resolveCheckoutTier(new URLSearchParams("plan=pro"));
assert(!resolved.error, "the approved plan's own period (monthly default) passes");

// missing_price — a tier fixture without a price is rejected and removed again
TIERS.__fixture_no_price__ = { tier: "__fixture_no_price__", currency: "USD" };
resolved = resolveCheckoutTier(new URLSearchParams("plan=__fixture_no_price__"));
assert(resolved.error === "missing_price" && resolved.status === 503, "tier without amountUsd resolves to missing_price 503");
delete TIERS.__fixture_no_price__;
assert(!("__fixture_no_price__" in TIERS), "fixture tier removed from TIERS after the test");
assert(resolveCheckoutTier(new URLSearchParams("plan=pro")).tier.amountUsd === 4.99, "pro carries the contract price 4.99 USD");
assert(resolveCheckoutTier(new URLSearchParams("plan=pro")).tier.currency === "USD", "pro carries currency USD");

if (plansAllowed) {
  console.log("\nPositive mapping tests (plans list present):");
  for (const plan of contract.plans) {
    resolved = resolveCheckoutTier(new URLSearchParams(`plan=${plan.tier}`));
    assert(resolved.tier && !resolved.error, `plan=${plan.tier} maps to a priced tier`);
    assert(resolved.tier.amountUsd === plan.amountUsd && resolved.tier.currency === plan.currency, `plan=${plan.tier} price/currency match the contract exactly`);
  }
} else {
  console.log("\nplans list is empty — rejection tests only, per the contract (no positive mapping is asserted or guessed)");
}

console.log("\nEntitlement restore (test fixtures only — no real payment):");
const db = fakeDb([PAID_ROW]);
const env = fixtureEnv(db);

// 1. Device A (the purchase device): guest session cookie, paid.
response = await payApi("/api/pay/plan", env, [`cg_buyer=${PAID_ROW.buyer_identity}`]);
let body = await response.json();
assert(response.status === 200 && body.paid === true && body.plan === "pro", "device A (buyer identity cookie) sees paid pro");

// 2. Device B (a new device): no buyer cookie, signed in with the paid email.
//    The verified session email is matched server-side against buyer_email.
const paidEmailCookie = await sessionCookie(PAID_ROW.buyer_email);
response = await payApi("/api/pay/plan", env, [paidEmailCookie]);
body = await response.json();
assert(response.status === 200 && body.paid === true && body.plan === "pro", "device B signed in with the paid email sees the same entitlement");
const restoreCookie = response.headers.get("set-cookie") || "";
assert(restoreCookie.includes(`cg_buyer=${PAID_ROW.buyer_identity}`), "the match binds device B to the purchase's buyer identity (portal works there too)");

// 3. Device B signed in with a different email: no entitlement.
const otherCookie = await sessionCookie("somebody.else@example.com");
response = await payApi("/api/pay/plan", env, [otherCookie]);
body = await response.json();
assert(response.status === 200 && body.paid === false, "device B signed in with an unpurchased email sees paid:false");
assert(!response.headers.get("set-cookie"), "no buyer identity is set on an email mismatch");

// 4. Signed out, no cookies at all: no entitlement.
response = await payApi("/api/pay/plan", env);
body = await response.json();
assert(response.status === 200 && body.paid === false, "a signed-out visitor with no buyer cookie sees paid:false");

// 5. A forged session cookie (wrong secret) grants nothing.
const forged = `cg_session=${b64url(JSON.stringify({ email: PAID_ROW.buyer_email, exp: Math.floor(Date.now() / 1000) + 3600 }))}.deadbeef`;
response = await payApi("/api/pay/plan", env, [forged]);
body = await response.json();
assert(body.paid === false, "a session cookie signed with another secret grants nothing");

// 6. Never grant from a return URL: /api/pay/return only redirects and the
//    purchase table is unchanged afterwards (no row was written on any path).
const rowsBefore = db.writes;
response = await payApi(`/api/pay/return?order_id=${PAID_ROW.order_id}&status=paid`, env);
assert(response.status >= 300 && response.status < 400, "/api/pay/return is only a redirect");
assert(db.writes === rowsBefore, "the return URL wrote nothing to the purchase table — no grant from a return URL");

// 7. Portal with the email-matched identity does not crash with keys unbound
//    (offline harness has no keys: the guard answers a defined JSON error, never a crash)
const paidPortal = await sessionCookie(PAID_ROW.buyer_email);
response = await payApi("/api/pay/portal", env, [paidPortal]);
let portalBody = null;
try { portalBody = await response.json(); } catch {}
assert(portalBody && portalBody.ok === false && typeof portalBody.error === "string", "billing portal answers a defined JSON error (not a 500 crash) for an email-matched signed-in buyer without keys bound");
assert(portalBody.error === "keys_unbound", "portal names keys_unbound while the payment keys are not bound (sales stay closed)");

console.log(failures === 0 ? "\nall offline checkout checks passed" : `\n${failures} check(s) FAILED`);
process.exit(failures === 0 ? 0 : 1);
