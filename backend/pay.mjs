// The site's own payment backend (Waffo, the owner's payment platform).
// Everything the /pricing/ page needs: checkout, return, plan, portal,
// status and the webhook that records purchases. The Worker picks its keys
// and product by the environment it runs in ([env.preview] test keys,
// [env.production] live keys), never by which keys it finds.
//
// This site sells one supporter tier: Pro, USD $4.99/month with a 7-day
// free trial. The tools themselves are free with no quotas and no usage
// counters (no paywall on anything that runs in the visitor's browser);
// Pro funds development and brings early previews and priority help.
// /api/pay/plan therefore reports the entitlements Pro actually adds, so
// no paid entitlement is ever hidden from the plan table.
import { WaffoPancake } from "@waffo/pancake-ts";
import { sessionFromRequest } from "./auth.mjs";

const TIERS = {
  pro: { tier: "pro", amountUsd: 4.99, currency: "USD", trialDays: 7 },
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
  if (tier === "pro") return env.WAFFO_PRODUCT_PRO || null;
  return null;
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
  const tier = TIERS[metadata.tier || metadata.shipsite_tier_id] ? (metadata.tier || "pro") : "pro";
  // A visitor who signed in before checkout carries their Google account in
  // the checkout metadata; the webhook stamps their Pro grant below, so
  // sign-in alone recognizes them on any device.
  const googleSub = typeof metadata.google_sub === "string" ? metadata.google_sub : null;
  const buyerIdentity = metadata.buyer_identity || data.orderMerchantExternalId || data.order_merchant_external_id || null;
  const amountRaw = data.amountUsd ?? data.amount_usd ?? data.amount;
  const amountUsd = typeof amountRaw === "string" ? Number.parseFloat(amountRaw) : Number(amountRaw);
  const buyerEmail = data.buyerEmail || data.buyer_email || data.customerEmail || null;
  const orderId = data.orderId || data.order_id || null;
  const path = "/api/pay/webhook";
  if (buyerIdentity && /purchase|paid|renew|subscription/.test(type)) {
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
  } else if (buyerIdentity && /refund|cancel|expire|fail/.test(type)) {
    await upsertPurchase(env, { buyerIdentity, orderId, tier, status: "canceled", amountUsd: Number.isFinite(amountUsd) ? amountUsd : undefined, buyerEmail, lastEvent: type });
  }
  // Keep the signed-in account's own grant in step with the purchase state:
  // Pro on a purchase or renewal, back to free on a refund or cancellation.
  if (googleSub && env.DB) {
    const granted = /purchase|paid|renew/.test(type)
      ? tier
      : /refund|cancel|expire|fail/.test(type)
        ? "free"
        : null;
    if (granted) {
      try {
        await env.DB
          .prepare(
            `INSERT INTO shipsite_plans (google_sub, tier, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(google_sub) DO UPDATE SET tier = excluded.tier, updated_at = excluded.updated_at`
          )
          .bind(String(googleSub).slice(0, 128), granted, new Date().toISOString())
          .run();
      } catch {
        // entitlements never fail the webhook
      }
    }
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
  if (!pathname.startsWith("/api/pay/")) return null;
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
      products: env.WAFFO_PRODUCT_PRO ? { pro: env.WAFFO_PRODUCT_PRO } : {},
      tier: { id: "pro", amountUsd: TIERS.pro.amountUsd, trialDays: TIERS.pro.trialDays, currency: TIERS.pro.currency },
    });
  }

  if (pathname === "/api/pay/checkout") {
    const tierId = url.searchParams.get("plan") || "pro";
    const tier = TIERS[tierId];
    if (!tier) {
      if (browserWants(request)) return payRedirect(new URL("/pricing/?billing=unknown-plan", url.origin).toString());
      return payJson({ ok: false, error: "unknown_plan" }, 404);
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
    // A signed-in visitor's account rides in the checkout metadata, so the
    // webhook can grant Pro to the sign-in itself (not just this device).
    const session = env.DB ? await sessionFromRequest(env, request) : null;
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
      const result = await client.checkout.authenticated.create({
        productId,
        storeId: config.storeId,
        currency: tier.currency,
        withTrial: true,
        buyerIdentity,
        orderMerchantExternalId: buyerIdentity,
        metadata: {
          shipsite_project_id: env.SHIPSITE_PROJECT_ID,
          shipsite_tier_id: tierId,
          trialDays: String(tier.trialDays),
          buyer_identity: buyerIdentity,
          tier: tierId,
          ...(session ? { google_sub: session.user_sub, user_email: session.user_email } : {}),
        },
      });
      if (!result?.checkoutUrl) throw new Error("no_checkout_url");
      await recordSiteEvent(env, "checkout_started", kept, { tier: tierId, amount_usd: tier.amountUsd }, buyerIdentity);
      return payRedirect(result.checkoutUrl, cookies);
    } catch (error) {
      // Temporary diagnostics: surface the provider's real failure reason to
      // the browser redirect, the JSON body and the checkout_failed event, so
      // the live cause can be read from shipsite_events.
      const reason = String(error?.message || error);
      const status = Number.isFinite(error?.status) ? error.status : null;
      await recordSiteEvent(env, "checkout_failed", kept, { tier: tierId, reason, status }, buyerIdentity);
      if (browserWants(request)) {
        const back = new URL("/pricing/", url.origin);
        back.searchParams.set("billing", "error");
        back.searchParams.set("reason", reason);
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
    const sessionId = url.searchParams.get("session_id");
    let row = null;
    if (env.DB) {
      if (sessionId) {
        row = await env.DB.prepare("SELECT * FROM shipsite_purchases WHERE order_id = ?1").bind(String(sessionId).slice(0, 128)).first();
      } else {
        const identity = buyerIdentityOf(request, url);
        if (identity) {
          row = await env.DB.prepare("SELECT * FROM shipsite_purchases WHERE buyer_identity = ?1 AND status = 'active'").bind(identity).first();
        }
      }
    }
    // Pro is recognized two ways: this device's purchase row (the guest flow
    // the owner tested), or the signed-in account — its own grant (stamped by
    // the webhook from the checkout metadata) or its email matching the
    // purchase record's buyer_email. Owner: 登录邮箱与购买记录 buyer_email
    // 匹配即自动识别 Pro.
    let session = null;
    let signedInTier = null;
    if (env.DB) {
      session = await sessionFromRequest(env, request);
      if (session) {
        const grant = await env.DB.prepare("SELECT tier FROM shipsite_plans WHERE google_sub = ?1").bind(session.user_sub).first();
        if (grant && grant.tier && grant.tier !== "free") {
          signedInTier = grant.tier;
        } else {
          const matched = await env.DB
            .prepare("SELECT tier FROM shipsite_purchases WHERE lower(buyer_email) = lower(?1) AND status = 'active' ORDER BY updated_at DESC LIMIT 1")
            .bind(session.user_email)
            .first();
          if (matched && matched.tier) signedInTier = matched.tier;
        }
      }
    }
    const paid = Boolean((row && row.status === "active") || signedInTier);
    const tier = paid ? (row && row.status === "active" ? row.tier : signedInTier) || "pro" : "free";
    // Pro's headline entitlement is bulk processing: up to 50 sources per
    // run. Free stays unlimited single-source generation with no quotas.
    const freeLimits = { styles: 5, priority_support: false, early_previews: false, bulk_max_items: 0 };
    const proLimits = { styles: 5, priority_support: true, early_previews: true, bulk_max_items: 50 };
    return payJson({
      paid,
      plan: paid ? tier : null,
      tier,
      signed_in: Boolean(session),
      plans: { free: { limits: freeLimits }, pro: { limits: proLimits } },
      limits: paid ? proLimits : freeLimits,
      bulk_max_items: paid ? 50 : 0,
      used: { generations: null, exports: null },
      session_id: sessionId || (row ? row.order_id : null),
    });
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
