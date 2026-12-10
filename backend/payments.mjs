// The site's own payment routes: Waffo guest selling for the Pro supporter
// pass ($4.99/month, 7-day trial, one tier). The site has no sign-in, so the
// buyer checks out anonymously; the order is bound to a one-time token cookie
// that /api/pay/return sets, and the webhook — the only writer of
// entitlements — carries that token back in the order metadata. The four
// funnel event names are reserved for this module and the webhook handler:
// /api/_site/events refuses a browser post of them (see worker.mjs).
import * as pancake from "@waffo/pancake-ts";

const TOKEN_COOKIE = "cg_buyer";
const ACTIVE_STATUSES = new Set(["active", "trialing"]);
const YEAR_SECONDS = 60 * 60 * 24 * 365;
const PAY_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
};

function payJson(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: PAY_HEADERS });
}

function payRedirect(location, status = 302, cookie = null) {
  const headers = { Location: location, "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };
  if (cookie) headers["Set-Cookie"] = cookie;
  return new Response(null, { status, headers });
}

function randomToken() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function publicOrigin(env, url) {
  if (env.SHIPSITE_ENVIRONMENT === "production" && env.NEXT_PUBLIC_SITE_URL) {
    return String(env.NEXT_PUBLIC_SITE_URL).replace(/\/+$/, "");
  }
  return url.origin;
}

// Production is bound only to the live keys and the preview only to the test
// keys (wrangler.toml + secrets), so which key is present decides the mode —
// never the other way round.
function payClient(env) {
  const merchantId = env.PAYMENT_MERCHANT_ID ?? env.PAYMENT_TEST_MERCHANT_ID;
  const privateKey = env.PAYMENT_PRIVATE_KEY ?? env.PAYMENT_TEST_PRIVATE_KEY;
  if (!merchantId || !privateKey) return { client: null, mode: null };
  const Client = pancake.WaffoPancake ?? pancake.Waffo ?? pancake.Client ?? pancake.default;
  if (typeof Client !== "function") return { client: null, mode: null };
  try {
    return { client: new Client({ merchantId, privateKey }), mode: env.PAYMENT_MERCHANT_ID ? "live" : "test" };
  } catch {
    return { client: null, mode: null };
  }
}

function cookieToken(request) {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === TOKEN_COOKIE) return rest.join("=").slice(0, 64);
  }
  return "";
}

// Worker-side analytics write, the same shipsite_events row shape the browser
// endpoint uses, with evs_ ids so a forged evt_ id cannot collide.
async function recordEventRow(env, name, sid, path, props) {
  if (!env.DB) return;
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const id = "evs_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const clean = {};
  for (const [key, value] of Object.entries(props).slice(0, 12)) {
    if (value === null || value === undefined) continue;
    const k = String(key).slice(0, 40);
    if (typeof value === "string") clean[k] = value.slice(0, 300);
    else if (typeof value === "number" && Number.isFinite(value)) clean[k] = value;
    else if (typeof value === "boolean") clean[k] = value;
  }
  await env.DB
    .prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
    .bind(id, name, String(path ?? "").slice(0, 300), JSON.stringify(clean), new Date().toISOString(), String(sid ?? "").slice(0, 100))
    .run();
}

export async function handlePayApi(request, env, url, pathname) {
  if (pathname === "/api/pay/status") return handleStatusGet(env);
  if (pathname === "/api/pay/checkout") return handleCheckoutGet(request, env, url);
  if (pathname === "/api/pay/return") return handleReturnGet(request, env, url);
  if (pathname === "/api/pay/plan") return handlePlanGet(request, env);
  if (pathname === "/api/pay/portal") return handlePortalGet(request, env, url);
  if (pathname === "/api/pay/webhook") return handleWebhookPost(request, env);
  return null;
}

function handleStatusGet(env) {
  const { client, mode } = payClient(env);
  return payJson({
    keysBound: Boolean(client),
    mode: mode ?? "unbound",
    project: String(env.SHIPSITE_PROJECT_ID ?? ""),
    products: env.WAFFO_PRODUCT_PRO ? [String(env.WAFFO_PRODUCT_PRO)] : [],
  });
}

// The buy control is a plain link (<a href="/api/pay/checkout?plan=pro">), so
// the redirect is a navigation the browser follows — never window.open().
async function handleCheckoutGet(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return payJson({ ok: false, error: "method_not_allowed" }, 405);
  }
  const plan = (url.searchParams.get("plan") ?? "").toLowerCase();
  if (plan !== "pro") return payJson({ ok: false, error: "unknown_plan" }, 400);
  const { client, mode } = payClient(env);
  if (!client || !mode || !env.DB || !env.WAFFO_STORE_ID || !env.WAFFO_PRODUCT_PRO || !env.SHIPSITE_PROJECT_ID) {
    return payJson({ ok: false, error: "payment_unavailable" }, 503);
  }
  const mark = (name, max = 100) => (url.searchParams.get(name) ?? "").slice(0, max);
  const sid = mark("sid");
  const landing = mark("landing");
  const ref = mark("ref");
  const offer = mark("offer");
  const variant = mark("variant");
  const moment = mark("moment");
  const token = randomToken();
  await env.DB
    .prepare("INSERT INTO shipsite_pay_checkouts (token, tier, mode, sid, landing, ref, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
    .bind(token, "pro", mode, sid, landing, ref, new Date().toISOString())
    .run();
  const origin = publicOrigin(env, url);
  const session = await client.checkout.anonymous.create({
    productId: String(env.WAFFO_PRODUCT_PRO),
    currency: "USD",
    withTrial: true,
    successUrl: `${origin}/api/pay/return?token=${token}`,
    cancelUrl: `${origin}/pricing/?pay=canceled`,
    metadata: {
      shipsite_project_id: String(env.SHIPSITE_PROJECT_ID),
      shipsite_token: token,
      shipsite_ref: ref,
      shipsite_offer: offer,
      shipsite_variant: variant,
      shipsite_moment: moment,
      shipsite_plan: "pro",
      shipsite_sid: sid,
    },
  });
  if (!session?.checkoutUrl) return payJson({ ok: false, error: "checkout_failed" }, 502);
  await recordEventRow(env, "checkout_started", sid, "/api/pay/checkout", {
    plan, landing, ref, offer, variant, moment, product: String(env.WAFFO_PRODUCT_PRO),
  });
  return payRedirect(session.checkoutUrl, 302);
}

// The provider sends the buyer back here after payment. The webhook usually
// has not landed yet, so this only binds the cookie; the pricing page then
// polls /api/pay/plan until the webhook has granted the plan.
async function handleReturnGet(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return payJson({ ok: false, error: "method_not_allowed" }, 405);
  }
  const target = `${publicOrigin(env, url)}/pricing/?pay=return`;
  const token = (url.searchParams.get("token") ?? "").slice(0, 64);
  if (!env.DB || !/^[a-f0-9]{32}$/.test(token)) return payRedirect(target, 303);
  const row = await env.DB.prepare("SELECT token FROM shipsite_pay_checkouts WHERE token = ?1").bind(token).first();
  if (!row) return payRedirect(target, 303);
  const cookie = `${TOKEN_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${YEAR_SECONDS}`;
  return payRedirect(target, 303, cookie);
}

async function handlePlanGet(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return payJson({ ok: false, error: "method_not_allowed" }, 405);
  }
  const token = cookieToken(request);
  if (!token || !env.DB) return payJson({ ok: true, plan: "free" });
  const order = await env.DB
    .prepare("SELECT tier, status, mode, period_end FROM shipsite_pay_orders WHERE token = ?1 ORDER BY updated_at DESC LIMIT 1")
    .bind(token)
    .first();
  if (order && ACTIVE_STATUSES.has(String(order.status))) {
    return payJson({ ok: true, plan: "pro", tier: String(order.tier), status: String(order.status), mode: String(order.mode), periodEnd: order.period_end ?? null });
  }
  return payJson({ ok: true, plan: "free" });
}

// Guest buyers manage and cancel in the provider's own portal, signed in by
// the email the webhook recorded on their order.
async function handlePortalGet(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return payJson({ ok: false, error: "method_not_allowed" }, 405);
  }
  const target = `${publicOrigin(env, url)}/pricing/?pay=portal`;
  const token = cookieToken(request);
  const { client } = payClient(env);
  if (!token || !client || !env.DB || !env.WAFFO_STORE_ID) return payRedirect(target, 303);
  const order = await env.DB
    .prepare("SELECT email FROM shipsite_pay_orders WHERE token = ?1 AND status IN ('active','trialing') ORDER BY updated_at DESC LIMIT 1")
    .bind(token)
    .first();
  if (!order?.email) return payRedirect(target, 303);
  try {
    const { portalUrl } = await client.auth.createCustomerPortalLink({
      storeId: String(env.WAFFO_STORE_ID),
      buyerIdentity: String(order.email),
    });
    if (!portalUrl) throw new Error("no_portal_url");
    return payRedirect(portalUrl, 302);
  } catch {
    return payRedirect(target, 303);
  }
}

// ---- Webhook: verify, deduplicate on (eventType, eventId), upsert. ----

function usdAmount(data) {
  const order = data.order ?? {};
  const breakdown = Array.isArray(data.planPrice?.breakdown) ? data.planPrice.breakdown : [];
  const candidates = [
    order.totalAmount?.amount,
    order.totalAmount,
    order.total?.amount,
    order.total,
    order.amountTotal,
    data.amount,
    data.total,
    data.listPrice?.total,
    breakdown.reduce((sum, line) => sum + (Number(line?.amount) || 0), 0),
  ];
  for (const value of candidates) {
    const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : NaN;
    if (Number.isFinite(n) && n >= 0) return Math.round(n * 100) / 100;
  }
  return null;
}

async function upsertOrder(env, patch) {
  const now = new Date().toISOString();
  const existing = await env.DB.prepare("SELECT id FROM shipsite_pay_orders WHERE id = ?1").bind(patch.id).first();
  if (existing) {
    await env.DB
      .prepare(
        "UPDATE shipsite_pay_orders SET token = ?2, tier = ?3, mode = ?4, status = ?5, email = ?6, subscription_id = ?7, period_end = ?8, amount_usd = ?9, updated_at = ?10 WHERE id = ?1",
      )
      .bind(patch.id, patch.token ?? null, patch.tier, patch.mode, patch.status, patch.email ?? null, patch.subscriptionId ?? null, patch.periodEnd ?? null, patch.amountUsd ?? null, now)
      .run();
  } else {
    await env.DB
      .prepare(
        "INSERT INTO shipsite_pay_orders (id, token, tier, mode, status, email, subscription_id, period_end, amount_usd, provider, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'waffo', ?10, ?10)",
      )
      .bind(patch.id, patch.token ?? null, patch.tier, patch.mode, patch.status, patch.email ?? null, patch.subscriptionId ?? null, patch.periodEnd ?? null, patch.amountUsd ?? null, now)
      .run();
  }
}

async function handleWebhookPost(request, env) {
  if (request.method !== "POST") return payJson({ ok: false, error: "method_not_allowed" }, 405);
  let event;
  try {
    const raw = await request.text();
    const signature = request.headers.get("x-waffo-signature") ?? "";
    event = pancake.verifyWebhook(raw, signature);
  } catch {
    return payJson({ ok: false, error: "invalid_signature" }, 401);
  }
  if (!env.DB) return payJson({ ok: false, error: "storage_unavailable" }, 503);
  const eventType = String(event?.eventType ?? event?.type ?? "");
  const eventId = String(event?.eventId ?? event?.id ?? "");
  if (!eventType) return payJson({ ok: true });
  const dedup = await env.DB
    .prepare("INSERT OR IGNORE INTO shipsite_pay_events (event_key, received_at) VALUES (?1, ?2)")
    .bind(`${eventType}:${eventId}`, new Date().toISOString())
    .run();
  if (dedup?.meta && Number(dedup.meta.changes) === 0) return payJson({ ok: true, duplicate: true });

  const { mode } = payClient(env);
  const data = event?.data ?? {};
  const meta = data.order?.orderMetadata ?? data.orderMetadata ?? {};
  const sid = String(meta.shipsite_sid ?? "").slice(0, 100);
  const token = String(meta.shipsite_token ?? "").slice(0, 64);
  const orderId = String(data.orderId ?? data.order?.orderId ?? data.order?.id ?? eventId ?? "").slice(0, 200);
  const email = String(data.buyerEmail ?? data.order?.buyerEmail ?? data.customer?.email ?? "").slice(0, 300);
  const amountUsd = usdAmount(data);
  const now = new Date().toISOString();

  if (eventType === "order.completed" || eventType === "subscription.activated") {
    const sub = data.subscription ?? {};
    const rawStatus = String(sub.status ?? "").toLowerCase();
    const status = rawStatus === "trialing" ? "trialing" : "active";
    const periodEnd = String(sub.currentPeriodEnd ?? sub.nextBillingAt ?? sub.trialEndsAt ?? sub.periodEnd ?? "") || null;
    if (orderId) {
      await upsertOrder(env, {
        id: `wo_${orderId}`,
        token,
        tier: "pro",
        mode: mode ?? "test",
        status,
        email,
        subscriptionId: String(sub.id ?? data.subscriptionId ?? "") || null,
        periodEnd,
        amountUsd,
      });
    }
    const paid = await env.DB
      .prepare("SELECT COUNT(*) AS n FROM shipsite_events WHERE name = 'purchase' AND json_extract(props, '$.order_id') = ?1")
      .bind(orderId)
      .first();
    if (!paid || Number(paid.n) === 0) {
      const landing = String(meta.shipsite_landing ?? "").slice(0, 300);
      const ref = String(meta.shipsite_ref ?? "").slice(0, 300);
      await recordEventRow(env, "checkout_completed", sid, "/api/pay/webhook", { plan: "pro", landing, ref });
      await recordEventRow(env, "purchase", sid, "/api/pay/webhook", {
        plan: "pro", order_id: orderId, amount_usd: amountUsd ?? undefined, landing, ref,
      });
    }
  } else if (eventType === "subscription.canceled") {
    if (orderId) {
      await upsertOrder(env, {
        id: `wo_${orderId}`,
        token,
        tier: "pro",
        mode: mode ?? "test",
        status: "canceled",
        email,
        subscriptionId: String(data.subscriptionId ?? data.subscription?.id ?? "") || null,
        periodEnd: null,
        amountUsd,
      });
    }
  } else if (eventType === "refund.succeeded") {
    if (orderId) {
      await upsertOrder(env, {
        id: `wo_${orderId}`,
        token,
        tier: "pro",
        mode: mode ?? "test",
        status: "refunded",
        email,
        subscriptionId: String(data.subscriptionId ?? "") || null,
        periodEnd: null,
        amountUsd,
      });
    }
    await recordEventRow(env, "refund", sid, "/api/pay/webhook", { plan: "pro", order_id: orderId, amount_usd: amountUsd ?? undefined });
  }
  return payJson({ ok: true });
}
