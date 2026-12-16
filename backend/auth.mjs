// backend/auth.mjs — Google sign-in, the site's one method (plan contract:
// backend-contract.md §2). Five routes under /api/auth/*, sessions in D1
// (shipsite_sessions — see migrations/0003_shipsite_sessions.sql):
//
//   GET  /api/auth/config           → { sign_in_ready } (no secrets in it)
//   GET  /api/auth/google/start     → 302 to Google's consent screen
//   GET  /api/auth/google/callback  → token exchange, session row, cookies
//   GET  /api/auth/me               → the signed-in account and its tier
//   POST /api/auth/logout           → deletes the session row, clears cookies
//
// Pro recognition (the owner's decision, orq_r1qqvnw51s): the login email
// matching the purchase record's buyer_email grants Pro automatically; a
// mismatch gets told to sign in with the purchase email instead. A webhook
// that can see the buyer's session also stamps shipsite_plans (google_sub).
//
// While GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not on the Worker, the
// feature is dormant by design: config answers sign_in_ready:false, start
// answers its declared google_auth_not_configured state, and the UI hides
// the dead control. Adding the secrets turns it on with no code change.

function randomId(bytes = 16) {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  let binary = "";
  for (const byte of buffer) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Web Crypto only — Workers have no node:crypto. */
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const SESSION_COOKIE = "shipsite_session";
export const SESSION_HINT_COOKIE = "shipsite_session_hint";
const STATE_COOKIE = "shipsite_oauth_state";
const RETURN_COOKIE = "shipsite_oauth_return";
const SESSION_DAYS = 30;

function parseCookies(header) {
  const out = {};
  for (const part of String(header ?? "").split(";")) {
    const cut = part.indexOf("=");
    if (cut > 0) out[part.slice(0, cut).trim()] = decodeURIComponent(part.slice(cut + 1).trim());
  }
  return out;
}

function secureCookie(name, value, maxAgeSeconds) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
  ];
  if (maxAgeSeconds !== undefined) parts.push(`Max-Age=${maxAgeSeconds}`);
  return parts.join("; ");
}

/** The JS-readable hint cookie (the visible UI only needs to know that a
 * session may exist; the server is the one who reads the real cookie). */
function hintCookie(maxAgeSeconds) {
  return `${SESSION_HINT_COOKIE}=1; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

function clearedCookies() {
  return [
    secureCookie(SESSION_COOKIE, "", 0),
    `${SESSION_HINT_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`,
  ];
}

function json(data, status = 200, headers = []) {
  // Headers arrive as pairs, or as a plain object from a single-cookie
  // caller — both normalize to pairs for the Response init.
  const pairs = Array.isArray(headers) ? headers : Object.entries(headers);
  return new Response(JSON.stringify(data), {
    status,
    headers: [["content-type", "application/json; charset=utf-8"], ...pairs],
  });
}

function redirect(location, headers = []) {
  return new Response(null, { status: 303, headers: [["location", location], ...headers] });
}

function wantsHtml(request) {
  const accept = request.headers.get("accept") ?? "";
  return accept.includes("text/html");
}

function sameOriginPath(candidate, origin) {
  if (!candidate) return "/";
  try {
    const url = new URL(candidate, origin);
    if (url.origin !== origin) return "/";
    return url.pathname + url.search + url.hash || "/";
  } catch {
    return "/";
  }
}

export function authConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

/** The Pro tier of a signed-in account: a stamped plans row, else the
 * purchase record whose buyer_email matches the login email. */
export async function tierForAccount(env, userSub, email) {
  try {
    const stamped = await env.DB.prepare(
      "SELECT tier FROM shipsite_plans WHERE google_sub = ? AND tier = 'pro'"
    )
      .bind(userSub)
      .first();
    if (stamped && stamped.tier === "pro") return "pro";
  } catch {
    /* table missing (migration not applied yet) — fall through */
  }
  if (email) {
    try {
      const purchase = await env.DB.prepare(
        "SELECT tier FROM shipsite_purchases WHERE lower(buyer_email) = lower(?) AND status = 'active'"
      )
        .bind(email)
        .first();
      if (purchase && purchase.tier) return purchase.tier;
    } catch {
      /* purchases table missing — no Pro */
    }
  }
  return "free";
}

/** The session behind a request's cookie, or null. Accepts either cookie
 * convention: the token whose SHA-256 is stored, or the row id itself. */
export async function sessionFromRequest(env, request) {
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies[SESSION_COOKIE];
  if (!token || !env.DB) return null;
  try {
    const byHash = await env.DB.prepare(
      "SELECT id, token_hash, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?"
    )
      .bind(await sha256Hex(token))
      .first();
    const row =
      byHash ??
      (await env.DB.prepare(
        "SELECT id, token_hash, user_sub, user_email, expires_at FROM shipsite_sessions WHERE id = ?"
      )
        .bind(token)
        .first());
    if (!row) return null;
    if (new Date(row.expires_at).getTime() <= Date.now()) return null;
    return row;
  } catch {
    return null;
  }
}

/** Everything /api/pay/* needs to know about the signed-in account. */
export async function accountForRequest(env, request) {
  const session = await sessionFromRequest(env, request);
  if (!session) return { session: null, tier: "free" };
  const tier = await tierForAccount(env, session.user_sub, session.user_email);
  return { session, tier };
}

function authorizeUrl(env, origin, state) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", `${origin}/api/auth/google/callback`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

async function exchangeCode(env, origin, code) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!response.ok) return null;
  const token = await response.json();
  if (!token.access_token) return null;
  const profile = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${token.access_token}` },
  });
  if (!profile.ok) return null;
  return profile.json();
}

export async function handleAuthApi(request, env, origin, pathname, searchParams) {
  // Only this router's own paths answer here; anything else falls through
  // (null) so a page request reaches the static assets, never an auth 404.
  if (!pathname || !pathname.startsWith("/api/auth/")) return null;
  if (!env.DB) return json({ error: "db_missing" }, 503);

  if (pathname === "/api/auth/config") {
    return json({ sign_in_ready: authConfigured(env), provider: "google" });
  }

  if (pathname === "/api/auth/google/start") {
    if (!authConfigured(env)) {
      const target = "/?sign_in=google_auth_not_configured";
      return wantsHtml(request) ? redirect(target) : json({ error: "google_auth_not_configured" }, 409);
    }
    const returnTo = sameOriginPath(searchParams.get("returnTo"), origin);
    const state = randomId(24);
    return redirect(authorizeUrl(env, origin, state), [
      ["set-cookie", secureCookie(STATE_COOKIE, state, 600)],
      ["set-cookie", secureCookie(RETURN_COOKIE, returnTo, 600)],
    ]);
  }

  if (pathname === "/api/auth/google/callback") {
    const error = searchParams.get("error");
    if (error) return redirect(`/?sign_in=${encodeURIComponent(error)}`);
    if (!authConfigured(env)) {
      const target = "/?sign_in=google_auth_not_configured";
      return wantsHtml(request) ? redirect(target) : json({ error: "google_auth_not_configured" }, 409);
    }
    const cookies = parseCookies(request.headers.get("cookie"));
    const code = searchParams.get("code");
    if (!code || !searchParams.get("state") || searchParams.get("state") !== cookies[STATE_COOKIE]) {
      return redirect("/?sign_in=state_mismatch");
    }
    const profile = await exchangeCode(env, origin, code);
    if (!profile || !profile.sub || !profile.email) return redirect("/?sign_in=google_exchange_failed");

    const token = randomId(32);
    const expires = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
    try {
      await env.DB.prepare(
        "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?, ?, ?, ?, ?)"
      )
        .bind(randomId(12), await sha256Hex(token), profile.sub, profile.email, expires)
        .run();
    } catch {
      return redirect("/?sign_in=session_store_failed");
    }
    const returnTo = sameOriginPath(cookies[RETURN_COOKIE], origin);
    return redirect(returnTo, [
      ["set-cookie", secureCookie(SESSION_COOKIE, token, SESSION_DAYS * 86400)],
      ["set-cookie", hintCookie(SESSION_DAYS * 86400)],
      ["set-cookie", `${STATE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`],
      ["set-cookie", `${RETURN_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`],
    ]);
  }

  if (pathname === "/api/auth/me") {
    const { session, tier } = await accountForRequest(env, request);
    if (!session) {
      // probe_safe route: signed out is a normal state, never an error code.
      // The hint cookie goes too, so a stale hint stops re-asking /me.
      return json(
        { signed_in: false, signedIn: false, email: null, tier: "free", plan: "free" },
        200,
        { "Set-Cookie": `${SESSION_HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax` },
      );
    }
    // The device's own purchase (the guest model) and whether the login
    // email matches its buyer_email — the client uses this to tell a buyer
    // signed in with the wrong address to come back with the right one.
    let purchase = { on_device: false, matched: false };
    const cookies = parseCookies(request.headers.get("cookie"));
    const buyer = cookies["cg_buyer"];
    if (buyer) {
      try {
        const row = await env.DB.prepare(
          "SELECT buyer_email, status FROM shipsite_purchases WHERE buyer_identity = ?"
        )
          .bind(buyer)
          .first();
        if (row && row.status === "active") {
          purchase = {
            on_device: true,
            matched: Boolean(session.user_email && row.buyer_email &&
              row.buyer_email.toLowerCase() === session.user_email.toLowerCase()),
          };
        }
      } catch {
        /* purchases table missing */
      }
    }
    return json({
      signed_in: true,
      signedIn: true,
      email: session.user_email,
      tier,
      plan: tier,
      subscription: tier === "pro",
      user: { email: session.user_email, name: null, picture: null },
      purchase,
    });
  }

  if (pathname === "/api/auth/logout") {
    const cookies = parseCookies(request.headers.get("cookie"));
    const token = cookies[SESSION_COOKIE];
    if (token && env.DB) {
      try {
        await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ? OR id = ?")
          .bind(await sha256Hex(token), token)
          .run();
      } catch {
        /* the cookies still clear below */
      }
    }
    // Both answers clear the session cookies; a browser navigation (the
    // account menu) gets the redirect back to the page it left.
    return wantsHtml(request) ? redirect("/", clearedCookies()) : json({ ok: true }, 200, clearedCookies());
  }

  return json({ error: "unknown_auth_route" }, 404);
}

/** Logout for a browser navigation (the account menu posts with a redirect
 * follow): same handler, HTML answer. */
export function logoutCookies() {
  return clearedCookies();
}
