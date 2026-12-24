// Passwordless sign-in for Pro buyers: Google OpenID Connect, no passwords.
// The visitor signs in with Google; Pro is recognised by matching the
// signed-in email against the purchase record's buyer_email (written by the
// payment webhook in pay.mjs). There is no traditional password signup
// anywhere on this site.
//
// Session transport: an HMAC-signed cookie (cg_session). The signing key is
// GOOGLE_CLIENT_SECRET — a server-only secret this Worker already needs for
// the OAuth token exchange — so no second secret has to be provisioned. The
// cookie is HttpOnly, Secure and SameSite=Lax and carries only the verified
// email and an expiry; every claim is checked against the purchase table on
// each /api/auth/session read.

const SESSION_COOKIE = "cg_session";
const HINT_COOKIE = "shipsite_session_hint";
const STATE_COOKIE = "cg_oauth_state";
const RETURN_COOKIE = "cg_signin_return";
const SESSION_TTL_S = 60 * 60 * 24 * 30; // 30 days
const STATE_TTL_S = 600;

const AUTH_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
};

function authJson(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: AUTH_HEADERS });
}

function b64urlFromBytes(bytes) {
  let s = btoa(String.fromCharCode(...bytes));
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlFromText(text) {
  return b64urlFromBytes(new TextEncoder().encode(text));
}

function bytesFromB64url(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmacSign(env, text) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.GOOGLE_CLIENT_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return b64urlFromBytes(new Uint8Array(mac));
}

function randomHex(byteLength) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function cookieValue(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

function cookieHeader(name, value, maxAge, httpOnly = true) {
  const parts = [`${name}=${value}`, "Path=/", "SameSite=Lax", `Max-Age=${maxAge}`, "Secure"];
  if (httpOnly) parts.push("HttpOnly");
  return parts.join("; ");
}

// Only same-origin paths may be returned to after sign-in: no protocol-relative
// or absolute URLs, so the state/return cookies can never send a visitor off-site.
function safeReturn(value) {
  const path = String(value ?? "");
  if (!path.startsWith("/") || path.startsWith("//")) return "/";
  return path.slice(0, 300);
}

async function readSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const payloadB64 = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  let expected;
  try {
    expected = await hmacSign(env, payloadB64);
  } catch {
    return null;
  }
  if (mac.length !== expected.length) return null;
  const a = bytesFromB64url(mac);
  const b = bytesFromB64url(expected);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  if (diff !== 0) return null;
  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(bytesFromB64url(payloadB64)));
  } catch {
    return null;
  }
  if (!payload || typeof payload.email !== "string" || typeof payload.exp !== "number") return null;
  if (payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

async function createSessionCookie(env, email) {
  const payload = b64urlFromText(JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_S }));
  const mac = await hmacSign(env, payload);
  return cookieHeader(SESSION_COOKIE, `${payload}.${mac}`, SESSION_TTL_S);
}

// Paid recognition: the signed-in email must match the buyer_email the
// payment webhook recorded on an active purchase, or hold active Bulk Pack
// credits recorded for that identity.
async function entitlementsByEmail(env, email) {
  const empty = { isPro: false, tier: null, bulkCredits: 0 };
  if (!env.DB || !email) return empty;
  try {
    const row = await env.DB
      .prepare("SELECT tier FROM shipsite_purchases WHERE lower(buyer_email) = ?1 AND status = 'active' LIMIT 1")
      .bind(email.toLowerCase())
      .first();
    let bulkCredits = 0;
    try {
      const credits = await env.DB
        .prepare("SELECT COUNT(*) AS n FROM shipsite_credits WHERE buyer_identity = ?1 AND status = 'active'")
        .bind(email.toLowerCase())
        .first();
      bulkCredits = Number(credits?.n ?? 0) || 0;
    } catch {
      // A fresh environment without the credits table still recognises subscriptions.
    }
    return { isPro: Boolean(row), tier: row?.tier ?? null, bulkCredits };
  } catch {
    // A fresh environment without the table must not fail sign-in itself.
    return empty;
  }
}

function emailFromIdToken(idToken) {
  if (typeof idToken !== "string" || !idToken.includes(".")) return null;
  const part = idToken.split(".")[1];
  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(bytesFromB64url(part)));
  } catch {
    return null;
  }
  if (payload && payload.email_verified === true && typeof payload.email === "string") return payload.email;
  return null;
}

async function googleStart(request, env, url) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return authJson({ ok: false, error: "sign_in_unconfigured" }, 503);
  }
  const returnTo = safeReturn(url.searchParams.get("return"));
  const state = randomHex(16);
  const authorize = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorize.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", `${url.origin}/api/auth/google/callback`);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("scope", "openid email");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("prompt", "select_account");
  return new Response(null, {
    status: 303,
    headers: {
      location: authorize.toString(),
      "set-cookie": [
        cookieHeader(STATE_COOKIE, state, STATE_TTL_S),
        cookieHeader(RETURN_COOKIE, encodeURIComponent(returnTo), STATE_TTL_S),
      ].join(", "),
    },
  });
}

async function googleCallback(request, env, url) {
  const returnTo = safeReturn(decodeURIComponent(cookieValue(request, RETURN_COOKIE) ?? ""));
  const fail = `${url.origin}${returnTo}${returnTo.includes("?") ? "&" : "?"}signin=failed`;
  const state = cookieValue(request, STATE_COOKIE);
  const code = url.searchParams.get("code");
  if (!state || !code || state !== url.searchParams.get("state")) return Response.redirect(fail, 303);
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return authJson({ ok: false, error: "sign_in_unconfigured" }, 503);

  let tokenResponse;
  try {
    tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }).toString(),
    });
  } catch {
    return Response.redirect(fail, 303);
  }
  if (!tokenResponse.ok) return Response.redirect(fail, 303);
  let tokenData;
  try {
    tokenData = await tokenResponse.json();
  } catch {
    return Response.redirect(fail, 303);
  }
  const email = emailFromIdToken(tokenData?.id_token);
  if (!email) return Response.redirect(fail, 303);

  const sessionCookie = await createSessionCookie(env, email);
  const clearState = cookieHeader(STATE_COOKIE, "", 0);
  const clearReturn = cookieHeader(RETURN_COOKIE, "", 0);
  return new Response(null, {
    status: 303,
    headers: {
      location: `${url.origin}${returnTo}`,
      "set-cookie": [sessionCookie, cookieHeader(HINT_COOKIE, "1", SESSION_TTL_S, false), clearState, clearReturn].join(", "),
    },
  });
}

async function authSession(request, env) {
  const configured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const session = await readSession(request, env);
  if (!session)
    return authJson({ signedIn: false, isPro: false, tier: null, bulkCredits: 0, googleConfigured: configured });
  const ent = await entitlementsByEmail(env, session.email);
  return authJson({
    signedIn: true,
    email: session.email,
    isPro: ent.isPro,
    tier: ent.tier,
    bulkCredits: ent.bulkCredits,
    googleConfigured: configured,
  });
}

function signOut() {
  return authJson(
    { ok: true },
    200,
  );
}

function signOutWithClear() {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { ...AUTH_HEADERS, "set-cookie": [cookieHeader(SESSION_COOKIE, "", 0), cookieHeader(HINT_COOKIE, "", 0, false)].join(", ") },
  });
}

// The header's account control (components/AccountArea.tsx) reads
// /api/auth/config on every page load to decide whether sign-in is offered at
// all. It needs a boolean answer — even sign_in_ready: false is the honest
// "not configured yet" — because anything else (the 404 HTML page the assets
// layer answers for an unknown path, or a 500) makes the page and the API
// disagree on the request. The Google redirect flow (/api/auth/google/start →
// consent → /api/auth/google/callback) is what a ready sign-in links to, so no
// one-tap client id is offered here: the browser flow is the implemented one.
function authConfig(env) {
  const clientId = typeof env.GOOGLE_CLIENT_ID === "string" ? env.GOOGLE_CLIENT_ID.trim() : "";
  const clientSecret = typeof env.GOOGLE_CLIENT_SECRET === "string" ? env.GOOGLE_CLIENT_SECRET.trim() : "";
  const sign_in_ready = /^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId) && clientSecret.length > 0;
  return authJson({ sign_in_ready, email_link_ready: false });
}

// The signed-in account the header's account control reads on every page load
// and on pageshow (gated by the readable shipsite_session_hint hint cookie,
// set alongside the session cookie at sign-in). Same session store as
// /api/auth/session, in the envelope AccountArea documents: {"signedIn": true,
// "user": {"email", "name", "picture"}, "plan": "<tier id>"|"free",
// "subscription": true|false}. The site identifies a visitor by email alone.
async function authMe(request, env) {
  const session = await readSession(request, env);
  if (!session) return authJson({ signedIn: false, plan: "free", subscription: false });
  const ent = await entitlementsByEmail(env, session.email);
  return authJson({
    signedIn: true,
    user: { email: session.email },
    plan: ent.isPro ? (ent.tier || "pro") : "free",
    subscription: ent.isPro,
    bulkCredits: ent.bulkCredits,
  });
}

export async function handleAuthApi(request, env, url) {
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  if (pathname === "/api/auth/session" && (request.method === "GET" || request.method === "HEAD")) return authSession(request, env);
  if (pathname === "/api/auth/config" && (request.method === "GET" || request.method === "HEAD")) return authConfig(env);
  if (pathname === "/api/auth/me" && (request.method === "GET" || request.method === "HEAD")) return authMe(request, env);
  if (pathname === "/api/auth/google/start" && request.method === "GET") return googleStart(request, env, url);
  if (pathname === "/api/auth/google/callback" && request.method === "GET") return googleCallback(request, env, url);
  if (pathname === "/api/auth/signout" && request.method === "POST") return signOutWithClear();
  if (pathname === "/api/auth/signout" && request.method === "GET") return signOutWithClear();
  if (pathname === "/api/auth/logout" && request.method === "POST") return signOutWithClear();
  return null;
}
