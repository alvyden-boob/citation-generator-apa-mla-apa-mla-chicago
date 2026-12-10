// The site's payment backend (Waffo), mounted by worker.mjs at /api/pay/*.
// Pro: $4.99/month subscription with a 7-day free trial. Guest sale: a
// signed-out buyer goes straight to the provider's hosted checkout.
// The environment picks its key pair by SHIPSITE_ENVIRONMENT, never by which
// key it finds: preview charges with the PAYMENT_TEST_* pair, production with
// the live PAYMENT_* pair.

import { WaffoPancake, verifyWebhook } from "@waffo/pancake-ts";

const TIERS = {
  pro: {
    name: "Pro",
    monthlyUsd: 4.99,
    trialDays: 7,
    // Entitlements from the pricing contract: the generator itself stays free
    // and unlimited (everything runs in the browser); Pro adds cloud backup
    // of the reference list and removes ads (offer-decisions.md, /pricing copy).
    limits: {
      cloudBackup: "cloud backup of your reference list, restore by email link on any device",
      ads: "none",
    },
  },
};

const FREE_LIMITS = {
  cloudBackup: "none — your reference list stays on this device only",
  ads: "shown on guide pages",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

function id(prefix) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  return crypto.subtle.digest("SHA-256", data).then((buf) =>
    Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("")
  );
}

function keyPairFor(env) {
  const test = env.SHIPSITE_ENVIRONMENT === "preview";
  return test
    ? { merchantId: env.PAYMENT_TEST_MERCHANT_ID, privateKey: env.PAYMENT_TEST_PRIVATE_KEY, mode: "test" }
    : { merchantId: env.PAYMENT_MERCHANT_ID, privateKey: env.PAYMENT_PRIVATE_KEY, mode: "live" };
}

function clientFor(env) {
  const keys = keyPairFor(env);
  if (!keys.merchantId || !keys.privateKey) return null;
  return new WaffoPancake({
    merchantId: keys.merchantId,
    privateKey: keys.privateKey,
    environment: keys.mode === "test" ? "test" : "prod",
  });
}

export async function handlePayApi(request, env, url, pathname) {
  try {
    switch (pathname) {
      case "/api/pay/checkout":
        return request.method === "GET" || request.method === "POST"
          ? await handleCheckout(request, env, url)
          : json({ ok: false, error: "method_not_allowed" }, 405);
      case "/api/pay/plan":
        return request.method === "GET" ? await handlePlan(request, env, url) : json({ ok: false, error: "method_not_allowed" }, 405);
      case "/api/pay/status":
        return request.method === "GET" ? handleStatus(env) : json({ ok: false, error: "method_not_allowed" }, 405);
      case "/api/pay/return":
        return request.method === "GET" ? await handleReturn(request, env, url) : json({ ok: false, error: "method_not_allowed" }, 405);
      case "/api/pay/portal":
        return await handlePortal(request, env, url);
      case "/api/pay/webhook":
        return request.method === "POST" ? await handleWebhook(request, env) : json({ ok: false, error: "method_not_allowed" }, 405);
      default:
        return null;
    }
  } catch (err) {
    console.error("pay-api-error:", err?.message ?? err);
    return json({ ok: false, error: "payment_unavailable" }, 503);
  }
}

async function handleCheckout(request, env, url) {
  const tierId = (url.searchParams.get("plan") || "").trim();
  const tier = TIERS[tierId];
  if (!tier) return json({ ok: false, error: "unknown_plan" }, 404);
  const client = clientFor(env);
  if (!client) return json({ ok: false, error: "api_key_missing" }, 503);
  const storeId = env.WAFFO_STORE_ID;
  if (!storeId) return json({ ok: false, error: "store_unconfigured" }, 503);

  // The product id comes from the store's catalog: pick the subscription
  // product tagged for this project + tier so checkout always charges the
  // price the contract records.
  const found = await findProduct(client, storeId, tierId, env.SHIPSITE_PROJECT_ID ?? "");
  if (!found) return json({ ok: false, error: "product_missing" }, 503);

  const ref = id("").slice(0, 16);
  const successUrl = new URL("/api/pay/return?session_id={CHECKOUT_SESSION_ID}", url.origin).toString();
  const session = await client.checkout.anonymous.create({
    productId: found.id,
    currency: "USD",
    successUrl,
    metadata: {
      shipsite_ref: ref,
      shipsite_offer: url.searchParams.get("offer") || "",
      shipsite_variant: url.searchParams.get("variant") || "",
      shipsite_moment: url.searchParams.get("moment") || "",
      shipsite_plan: tierId,
    },
  });
  const target = session?.checkoutUrl;
  if (!target) return json({ ok: false, error: "checkout_failed" }, 502);
  if (env.DB) {
    try {
      await env.DB.prepare(
        "INSERT INTO shipsite_orders (id, tier_id, status, provider, session_id, sfr, offer_id, variant, moment, created_at, updated_at) VALUES (?1,?2,'pending','waffo',?3,?4,?5,?6,?7,?8,?8)"
      )
        .bind(id("ord_"), tierId, session.checkoutSessionId || "", ref, url.searchParams.get("offer") || "", url.searchParams.get("variant") || "", url.searchParams.get("moment") || "", new Date().toISOString())
        .run();
    } catch (err) {
      console.warn("order-record-failed:", err?.message ?? err);
    }
  }
  return new Response(null, { status: 303, headers: { location: target, "cache-control": "no-store" } });
}

async function findProduct(client, storeId, tierId, projectId) {
  const result = await client.graphql.query({
    query: `query { store(id: "${storeId}") {
      subscriptionProducts { id name status metadata prices { currency } }
    } }`,
  });
  const products = (result?.data?.store?.subscriptionProducts ?? []).map((p) => ({
    ...p,
    metadata: typeof p.metadata === "string" ? JSON.parse(p.metadata || "{}") : p.metadata ?? {},
  }));
  return products.find(
    (p) => p.status === "active" && p.metadata?.shipsite_project_id === projectId && p.metadata?.shipsite_tier_id === tierId
  );
}

async function handlePlan(request, env, url) {
  const sessionId = url.searchParams.get("session_id");
  if (sessionId) {
    // Only these three fields, so a shared session link cannot read the account.
    const row = env.DB
      ? await env.DB.prepare("SELECT tier_id, status FROM shipsite_orders WHERE session_id = ?1 ORDER BY created_at DESC LIMIT 1").bind(sessionId).first()
      : null;
    const paid = Boolean(row && row.status === "paid");
    return json({ status: row?.status ?? "unknown", plan: paid ? row.tier_id : null, paid });
  }
  const email = await guestEmailOf(request, env);
  const paid = Boolean(email);
  return json({
    paid,
    plan: paid ? "pro" : null,
    limits: paid ? TIERS.pro.limits : FREE_LIMITS,
    used: {},
    plans: { pro: { limits: TIERS.pro.limits }, free: { limits: FREE_LIMITS } },
  });
}

async function guestEmailOf(request, env) {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(/(?:^|;\s*)shipsite_guest=([A-Za-z0-9._-]+)/);
  if (!match || !env.DB) return null;
  const hash = await sha256Hex(match[1]);
  const row = await env.DB.prepare("SELECT email FROM shipsite_sessions WHERE token_hash = ?1").bind(hash).first();
  return row?.email || null;
}

function handleStatus(env) {
  const keys = keyPairFor(env);
  return json({
    keysBound: Boolean(keys.merchantId && keys.privateKey),
    mode: keys.mode,
    project: env.SHIPSITE_PROJECT_ID ?? "",
    products: Object.keys(TIERS),
  });
}

async function handleReturn(request, env, url) {
  const sessionId = url.searchParams.get("session_id") || "";
  const token = id("").slice(0, 32);
  const headers = new Headers({ location: new URL("/pricing/?checkout=returned", url.origin).toString(), "cache-control": "no-store" });
  if (env.DB) {
    try {
      const hash = await sha256Hex(token);
      await env.DB.prepare("INSERT OR IGNORE INTO shipsite_sessions (token_hash, created_at) VALUES (?1, ?2)")
        .bind(hash, new Date().toISOString())
        .run();
      headers.append("set-cookie", `shipsite_guest=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000`);
    } catch (err) {
      console.warn("return-cookie-failed:", err?.message ?? err);
    }
  }
  return new Response(null, { status: 303, headers });
}

async function handlePortal(request, env, url) {
  const client = clientFor(env);
  if (!client) return json({ ok: false, error: "api_key_missing" }, 503);
  const email = await guestEmailOf(request, env);
  if (!email) {
    // Signed-out visitors are sent to pricing rather than a raw 401.
    return new Response(null, { status: 302, headers: { location: new URL("/pricing/", url.origin).toString() } });
  }
  const link = await client.auth.createCustomerPortalLink({ storeId: env.WAFFO_STORE_ID, email });
  const target = link?.url || link?.portalUrl;
  if (!target) return json({ ok: false, error: "portal_unavailable" }, 502);
  return new Response(null, { status: 303, headers: { location: target } });
}

async function handleWebhook(request, env) {
  const raw = await request.text();
  const key =
    env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY && env.SHIPSITE_ENVIRONMENT === "preview"
      ? env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY
      : env.WAFFO_WEBHOOK_PUBLIC_KEY;
  if (!key) return json({ ok: false, error: "webhook_key_missing" }, 503);
  let event;
  try {
    event = verifyWebhook(raw, request.headers.get("waffo-signature") || request.headers.get("signature"), {
      webhookPublicKey: key,
    });
  } catch {
    return json({ ok: false, error: "invalid_signature" }, 400);
  }
  if (!env.DB) return json({ ok: true });
  const dedupeId = `${event.eventType}:${event.eventId}`;
  try {
    await env.DB.prepare("INSERT INTO shipsite_webhook_events (id, applied_at) VALUES (?1, ?2)").bind(dedupeId, new Date().toISOString()).run();
  } catch {
    return json({ ok: true, duplicate: true });
  }
  const data = event.data ?? {};
  const email = String(data.buyerEmail ?? "");
  const amount = Number.parseFloat(String(event.amount ?? data.amount ?? "0"));
  switch (event.eventType) {
    case "checkout.completed":
    case "subscription.activated":
    case "order.completed": {
      const sessionId = String(data.checkoutSessionId ?? "");
      const row = sessionId
        ? await env.DB.prepare("SELECT id, tier_id FROM shipsite_orders WHERE session_id = ?1 ORDER BY created_at DESC LIMIT 1").bind(sessionId).first()
        : null;
      const now = new Date().toISOString();
      const periodEnd = data.currentPeriodEnd ? new Date(data.currentPeriodEnd).toISOString() : null;
      if (row) {
        await env.DB.prepare(
          "UPDATE shipsite_orders SET status='paid', email=?2, amount_usd=?3, provider_order_id=?4, provider_subscription_id=?5, provider_customer_id=?6, period_end=?7, updated_at=?8 WHERE id=?1"
        )
          .bind(row.id, email, Number.isFinite(amount) ? amount : null, String(data.orderId ?? ""), String(data.subscriptionId ?? ""), String(data.customerId ?? ""), periodEnd, now)
          .run();
      } else {
        await env.DB.prepare(
          "INSERT INTO shipsite_orders (id, email, tier_id, status, provider, provider_order_id, provider_subscription_id, amount_usd, period_end, created_at, updated_at) VALUES (?1,?2,?3,'paid','waffo',?4,?5,?6,?7,?8,?8)"
        )
          .bind(id("ord_"), email, "pro", String(data.orderId ?? ""), String(data.subscriptionId ?? ""), Number.isFinite(amount) ? amount : null, periodEnd, now)
          .run();
      }
      break;
    }
    case "subscription.renewed":
    case "subscription.recovered":
    case "subscription.payment_succeeded": {
      const subId = String(data.subscriptionId ?? "");
      const periodEnd = data.currentPeriodEnd ? new Date(data.currentPeriodEnd).toISOString() : null;
      await env.DB.prepare("UPDATE shipsite_orders SET status='paid', period_end=?2, amount_usd=?3, updated_at=?4 WHERE provider_subscription_id=?1")
        .bind(subId, periodEnd, Number.isFinite(amount) ? amount : null, new Date().toISOString())
        .run();
      break;
    }
    case "subscription.canceling":
    case "subscription.canceled":
    case "subscription.past_due":
    case "refund.succeeded": {
      const subId = String(data.subscriptionId ?? "");
      const status = event.eventType === "refund.succeeded" ? "refunded" : event.eventType === "subscription.past_due" ? "past_due" : "canceled";
      await env.DB.prepare("UPDATE shipsite_orders SET status=?2, canceled_at=?3, refunded_at=?4, updated_at=?3 WHERE provider_subscription_id=?1")
        .bind(subId, status, new Date().toISOString(), event.eventType === "refund.succeeded" ? new Date().toISOString() : null)
        .run();
      break;
    }
    default:
      break;
  }
  return json({ ok: true });
}
