// CSP script-src (CSP_SCRIPT_SRC wrangler var):
//   unset / anything else -> no script-src of either kind (the default). The
//                            enforced header still carries base-uri,
//                            object-src, frame-src, frame-ancestors and
//                            form-action on every response.
//   "enforce"             -> script-src joins the enforced header, by an
//                            explicit per-site decision.
// The default used to be Content-Security-Policy-Report-Only with no report
// endpoint: it enforced nothing, reported nowhere, and every browser logged a
// console error about it on every page, which the QA tester reported as the
// site's defect (Mashup Creator run_0a7bd2d5-2e9-infra-qa, 2026-11-14).
// Enforcing by default is not safe yet: the sites' ad and analytics tags load
// scripts the allowlist cannot foresee, and a blocked script is a broken tool
// or lost revenue that nothing on the page reports.
// The enforce allowlist comes from dist/__shipsite/csp.json (written by the
// postbuild generate-csp-manifest.mjs): per-route sha256 hashes for inline
// scripts plus the sanctioned external script hosts, with 'wasm-unsafe-eval'
// and blob: for the in-browser tools (WebAssembly decoders, blob-URL workers
// and audio worklets). A missing manifest or an unmapped route fails open: no
// script-src is sent for that response, with a console note so the gap is
// observable.
const cspManifestCache = new WeakMap();

function loadCspManifest(env, requestUrl) {
  let cached = cspManifestCache.get(env.ASSETS);
  if (!cached) {
    cached = env.ASSETS.fetch(new URL("/__shipsite/csp.json", requestUrl))
      .then(async (response) => {
        if (!response.ok) throw new Error(`status_${response.status}`);
        const manifest = await response.json();
        if (!manifest || typeof manifest !== "object" || typeof manifest.routes !== "object" || manifest.routes === null) {
          throw new Error("malformed_manifest");
        }
        return manifest;
      })
      .catch((error) => {
        console.warn(`csp-manifest-unavailable: withholding script-src (fail-open): ${error?.message ?? error}`);
        return null;
      });
    cspManifestCache.set(env.ASSETS, cached);
  }
  return cached;
}

// Request pathname -> manifest route key. Must stay behavior-identical to
// routeKeyForDistPath in scripts/generate-csp-manifest.mjs.
export function cspRouteKey(pathname) {
  let path = pathname;
  if (path.endsWith("/index.html")) path = path.slice(0, -"/index.html".length);
  else if (path.endsWith(".html")) path = path.slice(0, -".html".length);
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path === "" ? "/" : path;
}

// huggingface.co answers a model download whose Referer is a *.workers.dev
// page with a 404 and no CORS header, while the same request with no Referer,
// or with a custom-domain or pages.dev Referer, gets its CDN redirect and
// Access-Control-Allow-Origin (measured 2026-11-17). Under
// strict-origin-when-cross-origin every preview's on-device model failed to
// load and the tool fell back silently (Mashup Creator HTDemucs). A page on
// workers.dev (previews, dev Workers, a site with no domain yet) therefore
// sends no Referer off its own origin; a site on its own domain keeps the
// default policy, so ad networks, partners' referral reports and API keys
// restricted by referrer still see where the visitor came from. Must stay
// behavior-identical to referrerPolicyFor in worker.backend.mjs.
export function referrerPolicyFor(requestUrl) {
  let host = "";
  try { host = new URL(requestUrl).hostname.toLowerCase(); } catch { /* unparsable: strictest */ return "same-origin"; }
  return host === "workers.dev" || host.endsWith(".workers.dev") ? "same-origin" : "strict-origin-when-cross-origin";
}

// Search hygiene the asset layer leaves out (claude-seo audit of Beat Maker,
// 2026-11-18). Must stay behavior-identical to the same functions in
// worker.backend.mjs.
// - A visitor or crawler on plain http is sent to https once, permanently.
//   HSTS only works after a first https visit, and http answered 200, so
//   every page also existed at a second, insecure URL. Local hosts
//   (wrangler dev, the local stack) keep http.
export function httpsRedirectFor(requestUrl) {
  let url;
  try { url = new URL(requestUrl); } catch { return null; }
  if (url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || /^[\d.]+$/.test(host) || host.startsWith("[")) return null;
  url.protocol = "https:";
  return url.toString();
}

// - A page or crawler request is moved with 301. Any other method (a
//   webhook or form POST sent to http) gets 308, because a 301 lets the
//   client resend it as a GET without its body.
export function httpsRedirectStatus(method) {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}

// - The asset layer's trailing-slash redirect (/pricing -> /pricing/) is a
//   307, which says "temporary"; the slash URL is the canonical one for
//   good, so the redirect says so (308 keeps the method like 307 does).
export function permanentRedirectStatus(status) {
  return status === 307 ? 308 : status;
}

// - Next's hashed build output (/_next/static/), and the platform files
//   emit-static-assets.mjs names by their hash (/__shipsite/static/), never
//   change under their name, yet they were served max-age=0, so every page
//   view re-checked every script and stylesheet. Hashed files are cached for
//   a year, on a 304 too, since a revalidation answer replaces the cached
//   headers.
export function cacheControlFor(pathname, status) {
  return (status === 200 || status === 304) && (pathname.startsWith("/_next/static/") || pathname.startsWith("/__shipsite/static/")) ? "public, max-age=31536000, immutable" : null;
}

// Static public pages served from the wrong host alias (www vs apex) answer
// 301 to the canonical NEXT_PUBLIC_SITE_URL host, so search engines keep one
// host. Production only; the preview and every non-production host are never
// redirected, and API, payment, auth, account and callback addresses (and any
// URL carrying a session credential) stay exactly where they were asked for.
export function publicHostRedirect(request, env) {
  if (env.SHIPSITE_ENVIRONMENT !== "production" || !["GET", "HEAD"].includes(request.method)) return null;
  const url = new URL(request.url);
  let site;
  try { site = new URL(env.NEXT_PUBLIC_SITE_URL); } catch { return null; }
  if (site.protocol !== "https:" || site.port || site.pathname !== "/" || url.port || url.protocol !== "https:" ||
      !site.hostname.includes(".") || /(?:^|\.)(?:workers\.dev|pages\.dev|localhost)$/.test(site.hostname)) return null;
  const twin = site.hostname.startsWith("www.") ? site.hostname.slice(4) : "www." + site.hostname;
  if (url.hostname !== twin || !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$|^\/(?:robots\.txt|sitemap\.xml)$/i.test(url.pathname) ||
      /\/(?:api|auth|oauth|callback|login|logout|sign-?in|sign-?up|account|billing|checkout|pay|payment|webhook|admin)(?:\/|$)/i.test(url.pathname) ||
      /(?:^|[?&])(?:code|token|state|session_id)=/i.test(url.search)) return null;
  url.hostname = site.hostname;
  return url.href;
}

// A hashed stylesheet whose propagation window was missed (a 404 from the
// assets layer) is restored from the edge cache in production, and every
// fresh hashed CSS answer is staged into that cache for such a recovery.
// Cache availability never blocks asset delivery: any failure here returns
// the response the assets layer gave, untouched.
async function retainedStyle(request, response, env, ctx) {
  const url = new URL(request.url);
  if (env.SHIPSITE_ENVIRONMENT !== "production" || request.method !== "GET" || url.search ||
      request.headers.has("Authorization") || request.headers.has("Range") ||
      !/^\/(?:_next\/static\/(?:chunks|css)|__shipsite\/static)\/(?:recipe\.)?[a-z0-9_-]{8,}\.css$/i.test(url.pathname)) return response;
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return response;
    if (response.status === 404) {
      const old = await cache.match(url.href);
      if (old?.status === 200 && old.headers.get("X-Shipsite-Style") === "1" && /^text\/css\b/i.test(old.headers.get("Content-Type"))) return old;
    }
    if (ctx?.waitUntil && response.status === 200 && /^text\/css\b/i.test(response.headers.get("Content-Type")) &&
        !response.headers.has("Set-Cookie") && !/private|no-store/i.test(response.headers.get("Cache-Control"))) {
      const copy = new Response(response.clone().body, { headers: {
        "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=2592000, immutable", "X-Shipsite-Style": "1",
      } });
      ctx.waitUntil(cache.put(url.href, copy).catch(() => {}));
    }
  } catch { /* Cache availability never blocks asset delivery. */ }
  return response;
}

import { handlePayApi } from "./backend/pay.mjs";
import { handleAuthApi } from "./backend/auth.mjs";

export default {
  async fetch(request, env, ctx) {
    const secureUrl = httpsRedirectFor(request.url);
    if (secureUrl) return new Response(null, { status: httpsRedirectStatus(request.method), headers: { Location: secureUrl, "Cache-Control": "public, max-age=3600" } });
    const siteUrl = new URL(request.url);
    const siteApi = await handleSiteApi(request, env, siteUrl);
    if (siteApi) return siteApi;
    const payApi = await handlePayApi(request, env, siteUrl);
    if (payApi) return payApi;

    const publicHost = publicHostRedirect(request, env);
    if (publicHost) return new Response(null, {
      status: 301,
      headers: {
        Location: publicHost,
        "Cache-Control": "public, max-age=3600",
        "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
        "X-Content-Type-Options": "nosniff",
      },
    });

    let response = await env.ASSETS.fetch(request);
    // The cached-style recovery runs before the header pass, so a restored
    // answer is rebuilt with this worker's full security header set.
    response = await retainedStyle(request, response, env, ctx);
    const headers = new Headers(response.headers);
    const cacheControl = cacheControlFor(new URL(request.url).pathname, response.status);
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    // The assets layer answers a miss (404) with no Content-Type header at
    // all. Paired with the nosniff header this worker always sets, firefox
    // reports any such script/style miss as `blocked due to MIME type ("")
    // mismatch` — which reads like a serving bug and buried a propagation
    // 404 behind a MIME mystery (run_2873ca24-9c0-infra, 2026-08-12). A body
    // without a declared type is served as plain text, so the block message
    // names an honest type and the 404 stays diagnosable as a 404.
    if (!headers.has("Content-Type")) headers.set("Content-Type", "text/plain; charset=utf-8");
    const preview = env.SHIPSITE_ENVIRONMENT === "preview";
    headers.set("Content-Security-Policy", `base-uri 'self'; object-src 'none'; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors ${preview ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self' https://accounts.google.com https://connect.stripe.com`);
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    headers.set("X-Content-Type-Options", "nosniff");
    if (!preview) headers.set("X-Frame-Options", "DENY");
    else headers.delete("X-Frame-Options");
    headers.set("Referrer-Policy", referrerPolicyFor(request.url));
    headers.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    if (env.CF_VERSION_METADATA?.id) headers.set("X-Shipsite-Worker-Version", env.CF_VERSION_METADATA.id);
    const enforceScriptSrc = String(env.CSP_SCRIPT_SRC ?? "").toLowerCase() === "enforce";
    if (enforceScriptSrc && (headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      const manifest = await loadCspManifest(env, request.url);
      // Unknown paths serve the exported 404 page, so its hashes are the
      // right ones for every 404 response regardless of the requested path.
      const routeKey = response.status === 404 ? "/404" : cspRouteKey(new URL(request.url).pathname);
      const hashes = manifest?.routes?.[routeKey];
      if (Array.isArray(hashes)) {
        const hosts = Array.isArray(manifest.hosts) ? manifest.hosts : [];
        const scriptSrc = ["script-src 'self' 'wasm-unsafe-eval' blob:", ...hosts, ...hashes.map((hash) => `'${hash}'`)].join(" ");
        headers.set("Content-Security-Policy", `${headers.get("Content-Security-Policy")}; ${scriptSrc}; worker-src 'self' blob:`);
      } else if (manifest) {
        console.warn(`csp-route-unmapped:${routeKey} — withholding script-src (fail-open)`);
      }
    }
    const status = permanentRedirectStatus(response.status);
    return new Response(response.body, { status, statusText: status === response.status ? response.statusText : "Permanent Redirect", headers });
  },
};

// ---- The site's own API: contact form + anonymous first-party events. ----
// GETs on these addresses redirect to /contact/ (a visitor who opens one
// gets a page, not raw JSON); POSTs are the JSON contract the pages call.

const SITE_API_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
};

function siteJson(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: SITE_API_HEADERS });
}

function siteId(prefix) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const SITE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SITE_EVENT_RE = /^[a-z][a-z0-9_]{1,39}$/;

function visitorKeyOf(request) {
  return (request.headers.get("x-shipsite-qa-visit") || "").slice(0, 100);
}

function cleanText(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

async function handleSiteApi(request, env, url) {
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const authApi = await handleAuthApi(request, env, url);
  if (authApi) return authApi;
  if (pathname === "/api/export-list") return handleExportListPost(request);
  if (pathname === "/api/lookup") return handleLookupGet(request, url);
  if (pathname !== "/api/_site/contact" && pathname !== "/api/_site/events") return null;
  if (request.method === "GET" || request.method === "HEAD") {
    return new Response(null, {
      status: 303,
      headers: { location: new URL("/contact/", url.origin).toString(), "x-robots-tag": "noindex, nofollow" },
    });
  }
  if (request.method !== "POST") return siteJson({ ok: false, error: "method_not_allowed" }, 405);
  if (!env.DB) return siteJson({ ok: false, error: "storage_unavailable" }, 503);
  let body;
  try {
    body = await request.json();
  } catch {
    return siteJson({ ok: false, error: "invalid_body" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return siteJson({ ok: false, error: "invalid_body" }, 400);
  try {
    // await: handleEventPost/handleContactPost are async, so an un-awaited
    // Promise escapes this catch and the request 500s instead of dropping.
    return await (pathname === "/api/_site/contact" ? handleContactPost(request, env, body) : handleEventPost(request, env, body));
  } catch (err) {
    // Analytics must never fail the page: if storage is unavailable or the
    // tables are not migrated yet in a fresh environment, an event is simply
    // dropped and the request still succeeds. The contact form, whose whole
    // job is storing the message, reports the storage failure honestly.
    if (pathname === "/api/_site/events") return new Response(null, { status: 204 });
    return siteJson({ ok: false, error: "storage_unavailable" }, 503);
  }
}

// The reference-list export is a real same-origin HTTP download (D02): the
// page POSTs the generated text here and this answers it as an attachment.
// A blob:-anchor click does not raise a download event in every engine QA
// tests (WebKit treats blob: differently), so the file save goes over the
// wire with Content-Disposition instead; the generated text never leaves
// this site's own origin.
const EXPORT_MIME_RE = /^(text\/plain|application\/x-bibtex|application\/json)$/;const EXPORT_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/;

async function handleExportListPost(request) {
  if (request.method !== "POST") return siteJson({ ok: false, error: "method_not_allowed" }, 405);
  let form;
  try {
    form = await request.formData();
  } catch {
    return siteJson({ ok: false, error: "invalid_body" }, 400);
  }
  const text = String(form.get("text") ?? "");
  const filename = String(form.get("filename") ?? "");
  // Browsers' form encoding carries the mime as sent (e.g. "text/plain;charset=utf-8"):
  // accept a mime type with parameters and match on the type alone.
  const mime = String(form.get("mime") ?? "").split(";")[0].trim().toLowerCase();
  if (text.length > 500000) return siteJson({ ok: false, error: "invalid_body" }, 400);
  if (!EXPORT_NAME_RE.test(filename) || !EXPORT_MIME_RE.test(mime)) return siteJson({ ok: false, error: "invalid_body" }, 400);
  return new Response(text, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

// The citation lookup runs in the visitor's browser against the public
// catalogues (Crossref, Open Library) — keyless, as the plan chose. When the
// browser itself cannot reach those hosts (a restricted network, a privacy
// extension, a blocked egress), the page relays the same keyless GET through
// this route: no credentials, an https allowlist of the two hosts the page
// reads, nothing stored, nothing logged.
const LOOKUP_ALLOWLIST = new Set(["api.crossref.org", "openlibrary.org"]);

async function handleLookupGet(request, url) {
  if (request.method !== "GET") return siteJson({ ok: false, error: "method_not_allowed" }, 405);
  const target = String(url.searchParams.get("u") ?? "");
  let upstream;
  try {
    upstream = new URL(target);
  } catch {
    return siteJson({ ok: false, error: "invalid_target" }, 400);
  }
  if (upstream.protocol !== "https:" || !LOOKUP_ALLOWLIST.has(upstream.hostname.toLowerCase())) {
    return siteJson({ ok: false, error: "invalid_target" }, 400);
  }
  try {
    // Crossref's polite pool: a contact mailto gets steadier rate limits than
    // an anonymous relay.
    const response = await fetch(upstream.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": "CitationGeneratorOnline/1.0 (mailto:support@citationgeneratoronline.com)",
      },
      signal: AbortSignal.timeout(9000),
    });
    const body = await response.text();
    // Upstream semantics pass through untouched: 404 stays "no record",
    // 429/5xx stay "unavailable", so the page reads a relayed answer exactly
    // like its direct one (lookupUnavailable and provenance logic unchanged).
    return new Response(body, {
      status: response.status,
      headers: {
        "content-type": response.headers.get("content-type") || "application/json; charset=utf-8",
        "cache-control": "public, max-age=300",
        "x-robots-tag": "noindex, nofollow",
      },
    });
  } catch {
    return siteJson({ ok: false, error: "lookup_unavailable" }, 502);
  }
}

async function handleContactPost(request, env, body) {
  const name = cleanText(body.name, 200);
  const email = cleanText(body.email, 300);
  const message = cleanText(body.message, 10000);
  const path = cleanText(body.path, 300);
  if (!SITE_EMAIL_RE.test(email)) return siteJson({ ok: false, error: "invalid_email" }, 400);
  if (!message) return siteJson({ ok: false, error: "missing_message" }, 400);
  const vk = visitorKeyOf(request) || email;
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const recent = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE created_at > ?1 AND json_extract(payload, '$.vk') = ?2")
    .bind(since, vk)
    .first();
  if (recent && Number(recent.n) >= 5) return siteJson({ ok: false, error: "rate_limited" }, 429);
  const id = siteId("msg_");
  const payload = JSON.stringify({ name, email, message, vk, path });
  await env.DB
    .prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(id, path, payload, new Date().toISOString())
    .run();
  return siteJson({ ok: true, id });
}

async function handleEventPost(request, env, body) {
  const name = String(body.name ?? "");
  if (!SITE_EVENT_RE.test(name)) return siteJson({ ok: false, error: "invalid_name" }, 400);
  const sid = visitorKeyOf(request);
  if (sid) {
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const recent = await env.DB
      .prepare("SELECT COUNT(*) AS n FROM shipsite_events WHERE occurred_at > ?1 AND sid = ?2")
      .bind(since, sid)
      .first();
    if (recent && Number(recent.n) >= 400) return siteJson({ ok: false, error: "rate_limited" }, 429);
  }
  const raw = body.props && typeof body.props === "object" && !Array.isArray(body.props) ? body.props : {};
  const props = {};
  for (const [key, value] of Object.entries(raw).slice(0, 12)) {
    if (value === null || value === undefined) continue;
    const k = key.slice(0, 40);
    if (typeof value === "string") props[k] = value.slice(0, 300);
    else if (typeof value === "number" && Number.isFinite(value)) props[k] = value;
    else if (typeof value === "boolean") props[k] = value;
  }
  const id = siteId("evt_");
  await env.DB
    .prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
    .bind(id, name, cleanText(body.path, 300), JSON.stringify(props), new Date().toISOString(), sid)
    .run();
  if (Math.random() < 0.05) {
    const cutoff = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString();
    await env.DB.prepare("DELETE FROM shipsite_events WHERE occurred_at < ?1").bind(cutoff).run();
  }
  return siteJson({ ok: true });
}
