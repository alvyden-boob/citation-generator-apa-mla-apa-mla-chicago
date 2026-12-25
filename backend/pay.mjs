// The site's own payment backend (Waffo, the owner's payment platform).
// Everything the /pricing/ page needs: checkout, return, plan, portal,
// status and the webhook that records purchases. The Worker picks its keys
// and product by the environment it runs in ([env.preview] test keys,
// [env.production] live keys), never by which keys it finds.
//
// This site sells four tiers: Pro ($4.99/month or $49/year), Studio
// ($9.99/month or $99/year — Studio adds cloud-saved bibliographies) and the
// Bulk Pack ($9.99 one-time = 500 bulk citations that never expire) — each
// charged at purchase and covered by the refund guarantee: unhappy? Full
// refund within 7 days of purchase. The free tool keeps no usage counters
// (no paywall on anything that runs in the visitor's browser); the paid
// tiers fund development and add a bulk citation allowance: Pro 1,000
// citations a month, Studio 5,000, the Bulk Pack 500 one-time.
// /api/pay/plan reports the entitlements each tier actually adds, so no paid
// entitlement is ever hidden from the plan table.
import { WaffoPancake } from "@waffo/pancake-ts";
import { readSession } from "./auth.mjs";

// Limits per the approved pricing contract (monetization/1.3). batchCap is
// the most sources one bulk paste may hold; citationsPerMonth is the monthly
// bulk citation allowance a subscription grants (counted per signed-in
// account in the bulk_usage table); bibliography is Studio's cloud-saved
// bibliographies entitlement; packCitations is what one Bulk Pack grants
// once, never expiring.
function currentMonth() {
  const now = new Date();
  return now.getUTCFullYear() + "-" + String(now.getUTCMonth() + 1).padStart(2, "0");
}

export const TIERS = {
  pro: { tier: "pro", amountUsd: 4.99, currency: "USD", period: "monthly", batchCap: 50, citationsPerMonth: 1000, bibliography: false },
  "pro-annual": { tier: "pro-annual", amountUsd: 49, currency: "USD", period: "yearly", batchCap: 50, citationsPerMonth: 1000, bibliography: false },
  studio: { tier: "studio", amountUsd: 9.99, currency: "USD", period: "monthly", batchCap: 50, citationsPerMonth: 5000, bibliography: true },
  "studio-annual": { tier: "studio-annual", amountUsd: 99, currency: "USD", period: "yearly", batchCap: 50, citationsPerMonth: 5000, bibliography: true },
  "bulk-pack": { tier: "bulk-pack", amountUsd: 9.99, currency: "USD", period: "onetime", batchCap: 50, packCitations: 500 },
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
  // test and live alike can never target another merchant store.
  return new WaffoPancake({ merchantId: config.merchantId, privateKey: config.privateKey, storeId: config.storeId });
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
// purchase event, consumed citation-by-citation by /api/bulk/consume, voided
// on refund. A pack grants 500 citations (monetization/1.3). Rows written
// before that change carry citations_total NULL and keep their old value of
// one capped run (50 citations).
async function upsertCredit(env, row) {
  if (!env.DB) return;
  const citationsTotal = Number(row.citationsTotal ?? TIERS["bulk-pack"].packCitations);
  await env.DB
    .prepare(
      `INSERT INTO shipsite_credits (buyer_identity, order_id, status, amount_usd, buyer_email, last_event, updated_at, citations_total, citations_used)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0)
       ON CONFLICT(buyer_identity, order_id) DO UPDATE SET
         status = excluded.status, amount_usd = excluded.amount_usd,
         buyer_email = coalesce(excluded.buyer_email, shipsite_credits.buyer_email),
         last_event = excluded.last_event, updated_at = excluded.updated_at,
         citations_total = coalesce(shipsite_credits.citations_total, excluded.citations_total)`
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
    return payJson({
      keysBound: config.keysBound,
      mode: config.mode,
      project: env.SHIPSITE_PROJECT_ID,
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
    const allowedIntervals = tier.period === "yearly" ? ["", "yearly", "year", "annual", "y", "12m"] : ["", "monthly", "month", "m", "1m"];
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
      await recordSiteEvent(env, "checkout_started", kept, { tier: tierId, amount_usd: tier.amountUsd }, buyerIdentity);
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
    // A signed-in account's active purchase counts too: bulk always runs
    // signed in, and the allowance is counted against the account.
    const identity = buyerIdentityOf(request, url);
    const sessionId = identity ? url.searchParams.get("session_id") : null;
    const session = await readSession(request, env);
    const email = session?.email ?? null;
    let row = null;
    if (env.DB) {
      if (identity) {
        if (sessionId) {
          const candidate = await env.DB.prepare("SELECT * FROM shipsite_purchases WHERE order_id = ?1").bind(String(sessionId).slice(0, 128)).first();
          if (candidate && candidate.buyer_identity === identity) row = candidate;
        } else {
          row = await env.DB.prepare("SELECT * FROM shipsite_purchases WHERE buyer_identity = ?1 AND status = 'active' AND tier != 'bulk-pack'").bind(identity).first();
        }
      }
      if (!row && email) {
        row = await env.DB.prepare("SELECT * FROM shipsite_purchases WHERE lower(buyer_email) = ?1 AND status = 'active' AND tier != 'bulk-pack'").bind(email.toLowerCase()).first();
      }
    }
    // Bulk Pack citations left, across every active pack: matching by device
    // cookie (bought without signing in) or by the signed-in buyer email.
    let packRemaining = 0;
    if (env.DB && (identity || email)) {
      try {
        const creditRow = await env.DB
          .prepare(
            "SELECT COALESCE(SUM(COALESCE(citations_total, 50) - citations_used), 0) AS n FROM shipsite_credits " +
              "WHERE status = 'active' AND (buyer_identity = ?1 OR lower(buyer_email) = ?2) " +
              "AND citations_used < COALESCE(citations_total, 50)",
          )
          .bind(identity ?? "", email ? email.toLowerCase() : "")
          .first();
        packRemaining = Number(creditRow?.n ?? 0) || 0;
      } catch {
        // A fresh environment without the new credit columns still answers.
      }
    }
    // A subscription grants its tier's monthly citation allowance; a pack
    // grants the citations it still holds. Studio is Pro plus cloud-saved
    // bibliographies. Counters per the approved contract (monetization/1.3):
    // Pro 1,000 citations a month, Studio 5,000, a pack 500 one-time.
    const tierId = row && row.status === "active" && TIERS[row.tier] && row.tier !== "bulk-pack" ? row.tier : null;
    const tierInfo = tierId ? TIERS[tierId] : null;
    const paid = Boolean(tierInfo) || packRemaining > 0;
    let usedMonth = 0;
    if (env.DB && tierInfo && email) {
      try {
        const usage = await env.DB.prepare("SELECT used FROM bulk_usage WHERE account = ?1 AND month = ?2").bind(email.toLowerCase(), currentMonth()).first();
        usedMonth = Number(usage?.used ?? 0) || 0;
      } catch {
        // No usage table yet: report 0 used rather than failing the probe.
      }
    }
    const batchCap = tierInfo ? tierInfo.batchCap : packRemaining > 0 ? TIERS["bulk-pack"].batchCap : 0;
    const plans = {
      free: {
        name: "Free",
        price: { amount_usd: 0, period: "none" },
        limits: { styles: 5, bulk_citations_per_month: 0, single_citations_per_month: null, max_sources_per_bulk_paste: 0, cloud_saved_bibliographies: false },
      },
      pro: {
        name: "Pro",
        price: { amount_usd: 4.99, period: "monthly" },
        intro_offer: { first_period_price_usd: 0.99, label: "$0.99 for your first month, then $4.99/mo" },
        limits: { styles: 5, bulk_citations_per_month: 1000, max_sources_per_bulk_paste: 50, cloud_saved_bibliographies: false },
      },
      "pro-annual": {
        name: "Pro Annual",
        price: { amount_usd: 49, period: "yearly" },
        limits: { styles: 5, bulk_citations_per_month: 1000, max_sources_per_bulk_paste: 50, cloud_saved_bibliographies: false },
      },
      studio: {
        name: "Studio",
        price: { amount_usd: 9.99, period: "monthly" },
        limits: { styles: 5, bulk_citations_per_month: 5000, max_sources_per_bulk_paste: 50, cloud_saved_bibliographies: true, saved_list_style_switch: true },
      },
      "studio-annual": {
        name: "Studio Annual",
        price: { amount_usd: 99, period: "yearly" },
        limits: { styles: 5, bulk_citations_per_month: 5000, max_sources_per_bulk_paste: 50, cloud_saved_bibliographies: true, saved_list_style_switch: true },
      },
      "bulk-pack": {
        name: "Bulk Pack",
        price: { amount_usd: 9.99, period: "onetime" },
        limits: { styles: 5, bulk_citations: 500, max_sources_per_bulk_paste: 50, cloud_saved_bibliographies: false },
      },
    };
    const paidLimits = {
      styles: 5,
      plan: tierId ?? "bulk-pack",
      bulk_citations_per_month: tierInfo ? tierInfo.citationsPerMonth : 0,
      used_this_month: usedMonth,
      pack_citations_remaining: packRemaining,
      max_sources_per_bulk_paste: batchCap,
      cloud_saved_bibliographies: Boolean(tierInfo?.bibliography),
    };
    return payJson({
      paid,
      plan: tierId ?? (packRemaining > 0 ? "bulk-pack" : null),
      // Contract schema (backend-contract.md):
      tier: tierId,
      bulk_monthly_limit: tierInfo ? tierInfo.citationsPerMonth : null,
      bulk_used_month: usedMonth,
      pack_credits: packRemaining > 0 ? packRemaining : null,
      cloud_saved_bibliographies: Boolean(tierInfo?.bibliography),
      plans,
      limits: paid ? paidLimits : plans.free.limits,
      bulkCredits: packRemaining > 0 ? 1 : 0,
      session_id: row ? row.order_id : null,
    });
  }

  // POST /api/bulk/consume — the batch gate accepts either credential: an
  // active Pro/Studio subscription first (its monthly citation allowance,
  // counted in bulk_usage against the signed-in account), then Bulk Pack
  // citations (a pack is 500 citations that never expire; rows written
  // before that change hold one capped run of 50). Nothing is consumed when
  // the visitor holds neither. `count` is the sources in this batch (1–50).
  if (pathname === "/api/bulk/consume") {
    if (method !== "POST") return payJson({ ok: false, error: "method_not_allowed" }, 405);
    if (!env.DB) return payJson({ ok: false, error: "no_entitlement" }, 402);
    // Bulk generation is a signed-in feature (owner decision): the allowance
    // is counted against the account, never a bare device cookie.
    const identity = buyerIdentityOf(request, url);
    const session = await readSession(request, env);
    const email = session?.email ?? null;
    if (!email) return payJson({ ok: false, error: "sign_in_required" }, 401);
    let body = null;
    try {
      body = await request.json();
    } catch {
      body = null;
    }
    let count = Number(body?.count);
    if (!Number.isFinite(count) || count < 1) count = 1;
    if (count > 50) count = 50;
    const account = email.toLowerCase();
    const month = currentMonth();
    // 1. An active subscription counts against its tier's monthly allowance.
    const sub = await env.DB
      .prepare("SELECT tier, status FROM shipsite_purchases WHERE lower(buyer_email) = ?1 AND status = 'active' AND tier != 'bulk-pack' LIMIT 1")
      .bind(account)
      .first();
    let overCap = null;
    if (sub && TIERS[sub.tier] && sub.tier !== "bulk-pack") {
      const tierInfo = TIERS[sub.tier];
      const usage = await env.DB.prepare("SELECT used FROM bulk_usage WHERE account = ?1 AND month = ?2").bind(account, month).first();
      const used = Number(usage?.used ?? 0);
      if (used + count <= tierInfo.citationsPerMonth) {
        const updated = await env.DB
          .prepare("INSERT INTO bulk_usage (account, month, used) VALUES (?1, ?2, ?3) ON CONFLICT(account, month) DO UPDATE SET used = used + ?3")
          .bind(account, month, count)
          .run();
        if (updated) {
          return payJson({
            ok: true,
            granted: "subscription",
            tier: sub.tier,
            citations: count,
            monthlyLimit: tierInfo.citationsPerMonth,
            usedMonth: used + count,
            packRemaining: null,
          });
        }
      } else {
        overCap = { monthlyLimit: tierInfo.citationsPerMonth, usedMonth: used };
      }
      // Over the monthly allowance: fall through to pack citations if any.
    }
    // 2. Bulk Pack citations: consume up to `count` across active credit
    //    rows, atomically per row and guarded by the remaining citations.
    const creditRows = await env.DB
      .prepare(
        "SELECT rowid, COALESCE(citations_total, 50) AS total, citations_used FROM shipsite_credits " +
          "WHERE status = 'active' AND (buyer_identity = ?1 OR lower(buyer_email) = ?2) " +
          "AND citations_used < COALESCE(citations_total, 50) ORDER BY rowid",
      )
      .bind(identity ?? "", account)
      .all();
    let granted = 0;
    for (const creditRow of creditRows.results ?? []) {
      if (granted >= count) break;
      const available = Number(creditRow.total) - Number(creditRow.citations_used ?? 0);
      const take = Math.min(available, count - granted);
      if (take <= 0) continue;
      const consumed = await env.DB
        .prepare(
          "UPDATE shipsite_credits SET citations_used = citations_used + ?2, " +
            "status = CASE WHEN citations_used + ?2 >= COALESCE(citations_total, 50) THEN 'used' ELSE status END, " +
            "last_event = 'consumed', updated_at = ?3 " +
            "WHERE rowid = ?1 AND citations_used + ?2 <= COALESCE(citations_total, 50)",
        )
        .bind(creditRow.rowid, take, new Date().toISOString())
        .run();
      if (consumed?.meta?.changes) granted += take;
    }
    if (granted > 0) {
      const remaining = await env.DB
        .prepare(
          "SELECT COALESCE(SUM(COALESCE(citations_total, 50) - citations_used), 0) AS n FROM shipsite_credits " +
            "WHERE status = 'active' AND (buyer_identity = ?1 OR lower(buyer_email) = ?2) " +
            "AND citations_used < COALESCE(citations_total, 50)",
        )
        .bind(identity ?? "", account)
        .first();
      return payJson({ ok: true, granted: "credit", citations: granted, packRemaining: Number(remaining?.n ?? 0) });
    }
    if (overCap) {
      return payJson({ ok: false, error: "monthly_limit", monthlyLimit: overCap.monthlyLimit, usedMonth: overCap.usedMonth }, 402);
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
