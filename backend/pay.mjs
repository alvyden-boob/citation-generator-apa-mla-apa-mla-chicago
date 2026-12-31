// The site's own payment backend (Waffo, the owner's payment platform).
// Everything the /pricing/ page needs: checkout, return, plan, portal,
// status and the webhook that records purchases. The Worker picks its keys
// and product by the environment it runs in ([env.preview] test keys,
// [env.production] live keys), never by which keys it finds.
//
// This site sells four tiers: Pro ($4.99/month or $49/year), Studio
// ($9.99/month or $99/year) and the Bulk Pack ($6 one-time buy-out) — each
// charged at purchase and covered by the refund guarantee: unhappy? Full
// refund within 7 days of purchase. The tools themselves are free with no
// quotas and no usage counters (no paywall on anything that runs in the
// visitor's browser); the paid tiers fund development and add bulk
// processing, Word .docx batch export (Studio) and the priority queue.
// /api/pay/plan therefore reports the entitlements each tier actually adds,
// so no paid entitlement is ever hidden from the plan table.
import { WaffoPancake } from "@waffo/pancake-ts";

export const TIERS = {
  pro: { tier: "pro", amountUsd: 4.99, currency: "USD", period: "monthly", batchCap: 50, docx: false, priority: false },
  "pro-annual": { tier: "pro-annual", amountUsd: 49, currency: "USD", period: "yearly", batchCap: 50, docx: false, priority: false },
  studio: { tier: "studio", amountUsd: 9.99, currency: "USD", period: "monthly", batchCap: 200, docx: true, priority: true },
  "studio-annual": { tier: "studio-annual", amountUsd: 99, currency: "USD", period: "yearly", batchCap: 200, docx: true, priority: true },
  "bulk-pack": { tier: "bulk-pack", amountUsd: 6, currency: "USD", period: "onetime", batchCap: 50, docx: false, priority: false },
};

const PAY_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
};

const BUYER_COOKIE = "cg_buyer";
const RETURN_COOKIE = "cg_return";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function payJson(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: PAY_HEADERS });
}

function payRedirect(location, cookies = []) {
  const headers = new Headers({ Location: location, "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 303, headers });
}

function secureFor(url) {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

// keptPath (owner-accounts.md): the only paths /api/pay/return may send the
// buyer back to are same-origin paths on this site; anything else — another
// host, a protocol-relative URL, a //escaped query — is replaced with "/pricing/".
export function keptPath(value, siteOrigin) {
  if (!value) return null;
  let parsed;
  try {
    parsed = new URL(String(value), siteOrigin);
  } catch {
    return null;
  }
  if (parsed.origin !== siteOrigin) return null;
  const path = parsed.pathname.startsWith("/") ? parsed.pathname : null;
  if (!path) return null;
  const search = parsed.search;
  if (search && !/^[?&][A-Za-z0-9_%-]+=[A-Za-z0-9_%-]*(&[A-Za-z0-9_%-]+=[A-Za-z0-9_%-]*)*$/.test(search)) return null;
  return path + search;
}

function buyerIdentityOf(request, url) {
  const header = request.headers.get("cookie") || "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${BUYER_COOKIE}=([A-Za-z0-9_-]{8,80})`));
  return match ? match[1] : null;
}

function buyerCookie(url, identity) {
  return `${BUYER_COOKIE}=${identity}; Path=/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; SameSite=Lax${secureFor(url) ? "; Secure" : ""}`;
}

function returnCookie(url, path) {
  return `${RETURN_COOKIE}=${encodeURIComponent(path)}; Path=/; Max-Age=${60 * 60}; SameSite=Lax${secureFor(url) ? "; Secure" : ""}`;
}

// Last hosted checkout the provider actually returned for this Worker
// (diagnostic: the durable copy lives in the checkout_started event row).
let lastCheckout = null;

// The environment decides which key pair and which store the Worker charges
// with: preview takes the test keys and the test store, production the live
// ones. Never by finding whichever key happens to be set.
export function payConfig(env) {
  const preview = env.SHIPSITE_ENVIRONMENT !== "production";
  const merchantId = preview ? env.PAYMENT_TEST_MERCHANT_ID : env.PAYMENT_MERCHANT_ID;
  const privateKey = preview ? env.PAYMENT_TEST_PRIVATE_KEY : env.PAYMENT_PRIVATE_KEY;
  const storeId = env.WAFFO_STORE_ID;
  const keysBound = Boolean(merchantId && privateKey && storeId);
  return { preview, mode: preview ? "test" : "live", merchantId, privateKey, storeId, keysBound };
}

function clientFor(env) {
  const config = payConfig(env);
  if (!config.keysBound) return null;
  // storeId pins every call this client makes to this site's own store, so
  // test and live alike can never target another merchant store. environment
  // declares the mode explicitly (sent as X-Environment on customer-session
  // requests), so a test-key request can never land on the legacy sandbox
  // checkout host: the provider then answers with the store's own v2
  // one-page checkout.
  return new WaffoPancake({
    merchantId: config.merchantId,
    privateKey: config.privateKey,
    storeId: config.storeId,
    environment: config.mode === "test" ? "test" : "prod",
  });
}

// productId comes from the Waffo product this environment's store carries;
// the setup script records the ids in wrangler.toml vars (WAFFO_PRODUCT_PRO),
// so the Worker never guesses one.
function productIdFor(env, tier) {
  const ids = {
    pro: env.WAFFO_PRODUCT_PRO,
    "pro-annual": env.WAFFO_PRODUCT_PRO_ANNUAL,
    studio: env.WAFFO_PRODUCT_STUDIO,
    "studio-annual": env.WAFFO_PRODUCT_STUDIO_ANNUAL,
    "bulk-pack": env.WAFFO_PRODUCT_BULK_PACK,
  };
  return ids[tier] || null;
}

async function recordSiteEvent(env, name, path, props, sid) {
  if (!env.DB) return;
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const id = "evt_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const clean = {};
  for (const [key, value] of Object.entries(props || {}).slice(0, 12)) {
    if (value === null || value === undefined) continue;
    if (typeof value === "string") clean[key.slice(0, 40)] = value.slice(0, 300);
    else if (typeof value === "number" && Number.isFinite(value)) clean[key.slice(0, 40)] = value;
    else if (typeof value === "boolean") clean[key.slice(0, 40)] = value;
  }
  try {
    await env.DB
      .prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
      .bind(id, name, String(path || "").slice(0, 300), JSON.stringify(clean), new Date().toISOString(), sid ? String(sid).slice(0, 100) : null)
      .run();
  } catch {
    // analytics must never fail the flow
  }
}

async function upsertPurchase(env, row) {
  if (!env.DB) return;
  await env.DB
    .prepare(
      `INSERT INTO shipsite_purchases (buyer_identity, order_id, tier, status, amount_usd, period_end, buyer_email, last_event, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
       ON CONFLICT(buyer_identity) DO UPDATE SET
         order_id = excluded.order_id, tier = excluded.tier, status = excluded.status,
         amount_usd = excluded.amount_usd, period_end = excluded.period_end,
         buyer_email = coalesce(excluded.buyer_email, shipsite_purchases.buyer_email),
         last_event = excluded.last_event, updated_at = excluded.updated_at`
    )
    .bind(
      String(row.buyerIdentity).slice(0, 80),
      row.orderId ? String(row.orderId).slice(0, 128) : null,
      row.tier || "pro",
      row.status,
      row.amountUsd ?? null,
      row.periodEnd || null,
      row.buyerEmail ? String(row.buyerEmail).slice(0, 300) : null,
      row.lastEvent,
      new Date().toISOString()
    )
    .run();
}

// A Bulk Pack credit: one row per (buyer, order), granted on the webhook's
// purchase event, consumed atomically by /api/bulk/consume, voided on refund.
async function upsertCredit(env, row) {
  if (!env.DB) return;
  await env.DB
    .prepare(
      `INSERT INTO shipsite_credits (buyer_identity, order_id, status, amount_usd, buyer_email, last_event, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT(buyer_identity, order_id) DO UPDATE SET
         status = excluded.status, amount_usd = excluded.amount_usd,
         buyer_email = coalesce(excluded.buyer_email, shipsite_credits.buyer_email),
         last_event = excluded.last_event, updated_at = excluded.updated_at`
    )
    .bind(
      String(row.buyerIdentity).slice(0, 80),
      row.orderId ? String(row.orderId).slice(0, 128) : "credit",
      row.status,
      row.amountUsd ?? null,
      row.buyerEmail ? String(row.buyerEmail).slice(0, 300) : null,
      row.lastEvent,
      new Date().toISOString()
    )
    .run();
}

async function markEventApplied(env, eventId) {
  if (!env.DB || !eventId) return false;
  try {
    await env.DB
      .prepare("INSERT INTO shipsite_applied_events (id, applied_at) VALUES (?1, ?2)")
      .bind(String(eventId).slice(0, 200), new Date().toISOString())
      .run();
    return true;
  } catch {
    return false; // already applied
  }
}

function browserWants(request) {
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html");
}

// POST /api/pay/webhook — Waffo calls this with purchase, renewal,
// cancellation and refund events. The payload is verified with the SDK
// before anything is applied, and each event id is applied once.
async function handleWebhook(request, env) {
  const client = clientFor(env);
  if (!client) return payJson({ ok: false, error: "keys_unbound" }, 503);
  const raw = await request.text();
  const signature = request.headers.get("x-waffo-signature") || request.headers.get("x-signature") || "";
  try {
    await client.webhooks.verify(raw, signature, { environment: env.SHIPSITE_ENVIRONMENT === "production" ? "prod" : "test" });
  } catch (error) {
    return payJson({ ok: false, error: "invalid_signature" }, 400);
  }
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return payJson({ ok: false, error: "invalid_body" }, 400);
  }
  const eventId = event.id || event.eventId || event.event_id || null;
  const type = String(event.type || event.event || event.name || "").toLowerCase();
  if (!eventId || !(await markEventApplied(env, eventId))) {
    return payJson({ ok: true, duplicate: true });
  }
  const data = event.data || event.payload || event;
  const metadata = data.metadata || {};
  const rawTier = metadata.tier || metadata.shipsite_tier_id || "pro";
  const tier = TIERS[rawTier] ? rawTier : "pro";
  const buyerIdentity = metadata.buyer_identity || data.orderMerchantExternalId || data.order_merchant_external_id || null;
  const amountRaw = data.amountUsd ?? data.amount_usd ?? data.amount;
  const amountUsd = typeof amountRaw === "string" ? Number.parseFloat(amountRaw) : Number(amountRaw);
  const buyerEmail = data.buyerEmail || data.buyer_email || data.customerEmail || null;
  const orderId = data.orderId || data.order_id || null;
  const path = "/api/pay/webhook";
  if (buyerIdentity && /purchase|paid|renew|subscription/.test(type)) {
    if (tier === "bulk-pack") {
      // A Bulk Pack purchase grants one batch credit, not a subscription row:
      // it must never overwrite an active subscription on the same buyer.
      await upsertCredit(env, {
        buyerIdentity,
        orderId,
        status: /refund|cancel|churn/.test(type) ? "void" : "active",
        amountUsd: Number.isFinite(amountUsd) ? amountUsd : TIERS[tier].amountUsd,
        buyerEmail,
        lastEvent: type,
      });
    } else {
      await upsertPurchase(env, {
        buyerIdentity,
        orderId,
        tier,
        status: /refund|cancel|churn/.test(type) ? "canceled" : "active",
        amountUsd: Number.isFinite(amountUsd) ? amountUsd : TIERS[tier].amountUsd,
        periodEnd: data.periodEnd || data.period_end || data.currentPeriodEnd || null,
        buyerEmail,
        lastEvent: type,
      });
    }
  } else if (buyerIdentity && /refund|cancel|expire|fail/.test(type)) {
    await upsertPurchase(env, { buyerIdentity, orderId, tier, status: "canceled", amountUsd: Number.isFinite(amountUsd) ? amountUsd : undefined, buyerEmail, lastEvent: type });
  }
  if (/purchase|paid|renew/.test(type)) {
    await recordSiteEvent(env, "purchase", path, { tier, amount_usd: Number.isFinite(amountUsd) ? amountUsd : TIERS[tier].amountUsd, order_id: orderId }, buyerIdentity);
    await recordSiteEvent(env, "checkout_completed", path, { tier, order_id: orderId }, buyerIdentity);
  } else if (/refund/.test(type)) {
    await recordSiteEvent(env, "refund", path, { tier, amount_usd: Number.isFinite(amountUsd) ? amountUsd : TIERS[tier].amountUsd, order_id: orderId }, buyerIdentity);
  } else if (/cancel|expire|fail/.test(type)) {
    await recordSiteEvent(env, "purchase_canceled", path, { tier, order_id: orderId }, buyerIdentity);
  } else {
    await recordSiteEvent(env, "pay_webhook", path, { type, order_id: orderId }, buyerIdentity);
  }
  return payJson({ ok: true });
}

export async function handlePayApi(request, env, url) {
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  if (!pathname.startsWith("/api/pay/") && !pathname.startsWith("/api/bulk/")) return null;
  const config = payConfig(env);
  const method = request.method;

  if (pathname === "/api/pay/webhook") {
    if (method !== "POST") return payJson({ ok: false, error: "method_not_allowed" }, 405);
    return handleWebhook(request, env);
  }

  if (pathname === "/api/pay/status") {
    // The checkout host the provider actually returned on this deployment's
    // last hosted checkout: read from the latest checkout_started event row
    // (durable, survives isolates), falling back to this isolate's copy.
    let lastCheckoutReported = lastCheckout;
    if (env.DB) {
      try {
        const row = await env.DB.prepare("SELECT props, occurred_at FROM shipsite_events WHERE name = 'checkout_started' ORDER BY occurred_at DESC LIMIT 1").first();
        const props = row?.props ? JSON.parse(row.props) : null;
        if (props?.checkout_host) {
          lastCheckoutReported = {
            host: props.checkout_host,
            version: props.checkout_version || null,
            mode: props.checkout_mode || null,
            storeId: props.checkout_store_id || null,
            at: row.occurred_at,
          };
        }
      } catch {
        // a status probe must never fail on a missing table or row
      }
    }
    return payJson({
      keysBound: config.keysBound,
      provider: "waffo",
      mode: config.mode,
      storeId: config.storeId,
      project: env.SHIPSITE_PROJECT_ID,
      checkout: lastCheckoutReported,
      products: {
        pro: env.WAFFO_PRODUCT_PRO || null,
        "pro-annual": env.WAFFO_PRODUCT_PRO_ANNUAL || null,
        studio: env.WAFFO_PRODUCT_STUDIO || null,
        "studio-annual": env.WAFFO_PRODUCT_STUDIO_ANNUAL || null,
        "bulk-pack": env.WAFFO_PRODUCT_BULK_PACK || null,
      },
      tiers: Object.fromEntries(
        Object.entries(TIERS).map(([id, t]) => [id, { id, amountUsd: t.amountUsd, currency: t.currency, period: t.period }])
      ),
      tier: { id: "pro", amountUsd: TIERS.pro.amountUsd, currency: TIERS.pro.currency },
    });
  }

  // GET /api/pay/health — a lightweight reachability probe for the payment
  // provider, read by the pricing page's retry alert. One read-only GraphQL
  // call, coarse reasons only, never throws; payJson answers no-store.
  if (pathname === "/api/pay/health") {
    const checkedAt = new Date().toISOString();
    if (!config.keysBound) {
      return payJson({ ok: false, mode: config.mode, checkedAt, reason: "keys_unbound" });
    }
    try {
      const client = clientFor(env);
      const result = await client.graphql.query({ query: "query { stores { id status } }" });
      const ok = Boolean(result) && !result.errors;
      return payJson(
        ok
          ? { ok: true, mode: config.mode, checkedAt }
          : { ok: false, mode: config.mode, checkedAt, reason: "provider_error" },
      );
    } catch {
      return payJson({ ok: false, mode: config.mode, checkedAt, reason: "provider_unreachable" });
    }
  }

  if (pathname === "/api/pay/checkout") {
    const tierId = url.searchParams.get("plan") || "pro";
    const tier = TIERS[tierId];
    if (!tier) {
      if (browserWants(request)) return payRedirect(new URL("/pricing/?billing=unknown-plan", url.origin).toString());
      return payJson({ ok: false, error: "unknown_plan" }, 404);
    }
    // The plan id carries the term; an explicit interval that contradicts it
    // is refused, never silently charged on the wrong period
    // (offline-checkout.json: wrong_interval).
    const interval = (url.searchParams.get("period") || url.searchParams.get("interval") || "").toLowerCase();
    const allowedIntervals =
      tier.period === "yearly"
        ? ["", "yearly", "year", "annual", "y", "12m"]
        : tier.period === "onetime"
          ? ["", "onetime", "one-time", "one_time", "once"]
          : ["", "monthly", "month", "m", "1m"];
    if (!allowedIntervals.includes(interval)) {
      if (browserWants(request)) return payRedirect(new URL("/pricing/?billing=unknown-plan", url.origin).toString());
      return payJson({ ok: false, error: "wrong_interval" }, 400);
    }
    if (!config.keysBound) {
      if (browserWants(request)) return payRedirect(new URL("/pricing/?billing=unavailable", url.origin).toString());
      return payJson({ ok: false, error: "keys_unbound" }, 503);
    }
    const client = clientFor(env);
    const productId = productIdFor(env, tierId);
    if (!productId) {
      if (browserWants(request)) return payRedirect(new URL("/pricing/?billing=unavailable", url.origin).toString());
      return payJson({ ok: false, error: "product_missing" }, 503);
    }
    // A guest identity cookie: the same device reaches checkout, the return
    // page and the billing portal with the same plan, and the webhook keys
    // the purchase to it (orderMerchantExternalId carries it).
    let buyerIdentity = buyerIdentityOf(request, url);
    const cookies = [];
    if (!buyerIdentity) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      buyerIdentity = "cg" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
    cookies.push(buyerCookie(url, buyerIdentity));
    const kept = keptPath(url.searchParams.get("from"), url.origin) || keptPath(request.headers.get("referer"), url.origin) || "/pricing/";
    cookies.push(returnCookie(url, kept));
    try {
      // The $1 first-month hook is the platform's own way: a fixed-amount
      // coupon (duration Once — one billing period) applied server-side only
      // when this buyer identity has never purchased, so a returning or
      // cancelled buyer never sees it again.
      let couponId = tierId === "pro" ? env.WAFFO_COUPON_PRO_FIRST || null : null;
      if (couponId && env.DB) {
        try {
          const prior = await env.DB.prepare("SELECT 1 AS bought FROM shipsite_purchases WHERE buyer_identity = ?1 LIMIT 1").bind(buyerIdentity).first();
          if (prior) couponId = null;
        } catch {
          couponId = null;
        }
      }
      const result = await client.checkout.authenticated.create({
        productId,
        storeId: config.storeId,
        // Declare the v2 one-page checkout explicitly: a request that lands
        // in test mode without it can be answered with the legacy
        // checkout-sandbox.waffo.ai host instead of this store's own hosted
        // checkout. mode itself is declared on the client (environment).
        checkoutVersion: "v2",
        currency: tier.currency,
        buyerIdentity,
        ...(couponId ? { couponId } : {}),
        orderMerchantExternalId: buyerIdentity,
        metadata: {
          shipsite_project_id: env.SHIPSITE_PROJECT_ID,
          shipsite_tier_id: tierId,
          buyer_identity: buyerIdentity,
          tier: tierId,
        },
      });
      if (!result?.checkoutUrl) throw new Error("no_checkout_url");
      // Keep the checkout host the provider actually returned, so
      // GET /api/pay/status can report the connected provider, project,
      // store and checkout host QA is asked to confirm.
      let checkoutHost = null;
      try {
        checkoutHost = new URL(result.checkoutUrl).host;
      } catch {
        // unparseable checkout URL: recorded as null, the redirect still works
      }
      const checkoutVersion = result.checkoutVersion || null;
      lastCheckout = { host: checkoutHost, version: checkoutVersion, mode: config.mode, storeId: config.storeId, at: new Date().toISOString() };
      await recordSiteEvent(env, "checkout_started", kept, { tier: tierId, amount_usd: tier.amountUsd, checkout_host: checkoutHost, checkout_version: checkoutVersion, checkout_mode: config.mode, checkout_store_id: config.storeId }, buyerIdentity);
      return payRedirect(result.checkoutUrl, cookies);
    } catch (error) {
      // The provider's real failure reason goes to the checkout_failed event
      // (readable from shipsite_events) and the JSON body — never to the
      // user-visible redirect URL.
      const reason = String(error?.message || error);
      const status = Number.isFinite(error?.status) ? error.status : null;
      await recordSiteEvent(env, "checkout_failed", kept, { tier: tierId, reason, status }, buyerIdentity);
      if (browserWants(request)) {
        const back = new URL("/pricing/", url.origin);
        back.searchParams.set("billing", "error");
        return payRedirect(back.toString(), cookies);
      }
      return payJson({ ok: false, error: "checkout_failed", reason, status }, 502);
    }
  }

  if (pathname === "/api/pay/return") {
    // The buyer is back from the provider's checkout. Their device already
    // carries the identity cookie; send them to the page they left with a
    // success marker. The purchase row lands with the webhook, and the page
    // polls /api/pay/plan for it.
    const kept = keptPath(request.headers.get("referer"), url.origin) || null;
    let target = kept;
    if (!target) {
      const header = request.headers.get("cookie") || "";
      const match = header.match(new RegExp(`(?:^|;\\s*)${RETURN_COOKIE}=([^;]+)`));
      target = match ? keptPath(decodeURIComponent(match[1]), url.origin) : null;
    }
    if (!target) target = "/pricing/";
    const sep = target.includes("?") ? "&" : "?";
    return payRedirect(url.origin + target + `${sep}checkout=success`);
  }

  if (pathname === "/api/pay/plan") {
    // A cookie-free visitor gets only the free plan and the public limits:
    // buyer identity and any private grant (a paid row, an order id) are read
    // solely from this device's buyer cookie. A session_id in the query alone
    // proves nothing and is honoured only when the cookie matches that order.
    const identity = buyerIdentityOf(request, url);
    const sessionId = identity ? url.searchParams.get("session_id") : null;
    let row = null;
    if (env.DB && identity) {
      if (sessionId) {
        const candidate = await env.DB.prepare("SELECT * FROM shipsite_purchases WHERE order_id = ?1").bind(String(sessionId).slice(0, 128)).first();
        if (candidate && candidate.buyer_identity === identity) row = candidate;
      } else {
        row = await env.DB.prepare("SELECT * FROM shipsite_purchases WHERE buyer_identity = ?1 AND status = 'active'").bind(identity).first();
      }
    }
    let credits = 0;
    if (env.DB && identity) {
      const creditRow = await env.DB
        .prepare("SELECT COUNT(*) AS n FROM shipsite_credits WHERE buyer_identity = ?1 AND status = 'active'")
        .bind(identity)
        .first();
      credits = Number(creditRow?.n ?? 0);
    }
    // A subscription grants its tier's entitlements; unused Bulk Pack credits
    // grant the bulk run they each cover. Studio is Pro plus the .docx batch
    // export and the priority queue.
    const tierId = row && row.status === "active" && TIERS[row.tier] && row.tier !== "bulk-pack" ? row.tier : null;
    const tierInfo = tierId ? TIERS[tierId] : null;
    const paid = Boolean(tierInfo) || credits > 0;
    const batchCap = tierInfo ? tierInfo.batchCap : credits > 0 ? TIERS["bulk-pack"].batchCap : 0;
    const freeLimits = { styles: 5, batch_cap: 0, docx_export: false, priority_queue: false };
    const paidLimits = { styles: 5, batch_cap: batchCap, docx_export: Boolean(tierInfo?.docx), priority_queue: Boolean(tierInfo?.priority) };
    return payJson({
      paid,
      plan: tierId ?? (credits > 0 ? "bulk-pack" : null),
      plans: {
        free: { limits: freeLimits },
        pro: { limits: { styles: 5, batch_cap: 50, docx_export: false, priority_queue: false } },
        studio: { limits: { styles: 5, batch_cap: 200, docx_export: true, priority_queue: true } },
      },
      limits: paid ? paidLimits : freeLimits,
      bulkCredits: credits,
      used: { generations: null, exports: null },
      session_id: row ? row.order_id : null,
    });
  }

  // POST /api/bulk/consume — the batch gate accepts either credential: an
  // active Pro/Studio subscription runs unlimited capped batches; otherwise
  // one Bulk Pack credit is consumed atomically for this run. Nothing is
  // consumed when the visitor holds neither.
  if (pathname === "/api/bulk/consume") {
    if (method !== "POST") return payJson({ ok: false, error: "method_not_allowed" }, 405);
    if (!env.DB) return payJson({ ok: false, error: "no_entitlement" }, 402);
    const identity = buyerIdentityOf(request, url);
    if (!identity) return payJson({ ok: false, error: "no_entitlement" }, 402);
    const sub = await env.DB
      .prepare("SELECT tier, status FROM shipsite_purchases WHERE buyer_identity = ?1 AND status = 'active' LIMIT 1")
      .bind(identity)
      .first();
    if (sub && TIERS[sub.tier] && sub.tier !== "bulk-pack") {
      return payJson({ ok: true, granted: "subscription", tier: sub.tier, batchCap: TIERS[sub.tier].batchCap, docx: TIERS[sub.tier].docx, priority: TIERS[sub.tier].priority });
    }
    const credit = await env.DB
      .prepare("SELECT rowid FROM shipsite_credits WHERE buyer_identity = ?1 AND status = 'active' LIMIT 1")
      .bind(identity)
      .first();
    if (credit) {
      const consumed = await env.DB
        .prepare("UPDATE shipsite_credits SET status = 'used', last_event = 'consumed', updated_at = ?2 WHERE rowid = ?1 AND status = 'active'")
        .bind(credit.rowid, new Date().toISOString())
        .run();
      if (consumed && consumed.meta && consumed.meta.changes) {
        const remaining = await env.DB
          .prepare("SELECT COUNT(*) AS n FROM shipsite_credits WHERE buyer_identity = ?1 AND status = 'active'")
          .bind(identity)
          .first();
        return payJson({ ok: true, granted: "credit", batchCap: TIERS["bulk-pack"].batchCap, docx: false, priority: false, remaining: Number(remaining?.n ?? 0) });
      }
    }
    return payJson({ ok: false, error: "no_entitlement" }, 402);
  }

  if (pathname === "/api/pay/portal") {
    const identity = buyerIdentityOf(request, url);
    if (!config.keysBound) {
      if (browserWants(request)) return payRedirect(new URL("/pricing/?billing=unavailable", url.origin).toString());
      return payJson({ ok: false, error: "keys_unbound" }, 503);
    }
    if (!identity) {
      // No purchase on this device: send the visitor back to the pricing
      // page with a hint, never an error.
      if (browserWants(request)) return payRedirect(new URL("/pricing/?portal=none", url.origin).toString());
      return payJson({ ok: false, error: "no_purchase_on_device" }, 401);
    }
    try {
      const client = clientFor(env);
      const link = await client.auth.createCustomerPortalLink({ storeId: config.storeId, buyerIdentity: identity });
      if (!link?.portalUrl) throw new Error("no_portal_url");
      return payRedirect(link.portalUrl);
    } catch (error) {
      if (browserWants(request)) return payRedirect(new URL("/pricing/?portal=error", url.origin).toString());
      return payJson({ ok: false, error: "portal_failed" }, 502);
    }
  }

  return null;
}
