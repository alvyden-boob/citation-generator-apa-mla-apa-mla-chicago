// Studio's cloud-saved bibliographies (backend-contract.md). A saved
// bibliography stores the citation fields and provenance of every entry, so
// the same list can be re-formatted in any style when it is loaded. A
// signed-out visitor gets 401 sign_in_required; a signed-in visitor without
// an active Studio plan gets 403 plan_required. Every row is scoped to the
// signed-in account's email, and every answer is JSON with no-store so a
// visitor's saved work is never served from a cache.
const MAX_ENTRIES = 500;
const MAX_BYTES = 2_000_000;

const BIB_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
};

function bibJson(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: BIB_HEADERS });
}

function randomId() {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return "bib_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// The Studio entitlement is read straight from the purchase record: an
// active Studio or Studio Annual subscription on the signed-in email.
async function studioAccount(env, email) {
  if (!env.DB || !email) return { allowed: false, tier: null };
  try {
    const row = await env.DB
      .prepare("SELECT tier FROM shipsite_purchases WHERE lower(buyer_email) = ?1 AND status = 'active' LIMIT 1")
      .bind(email.toLowerCase())
      .first();
    const tier = row?.tier ?? null;
    return { allowed: tier === "studio" || tier === "studio-annual", tier };
  } catch {
    return { allowed: false, tier: null };
  }
}

// Entries are stored as plain data so a saved list survives this component's
// shape changing. Everything outside fields/provenance/label/sourceType is
// dropped, never trusted from the client.
function cleanEntries(raw) {
  if (!Array.isArray(raw)) return null;
  if (raw.length > MAX_ENTRIES) return null;
  const entries = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const fields = entry.fields && typeof entry.fields === "object" && !Array.isArray(entry.fields) ? entry.fields : {};
    const provenance = entry.provenance && typeof entry.provenance === "object" && !Array.isArray(entry.provenance) ? entry.provenance : {};
    entries.push({
      fields,
      provenance,
      sourceType: typeof entry.sourceType === "string" ? entry.sourceType.slice(0, 40) : "journal",
      label: typeof entry.label === "string" ? entry.label.slice(0, 300) : "",
    });
  }
  if (JSON.stringify(entries).length > MAX_BYTES) return null;
  return entries;
}

function titleOf(raw) {
  return typeof raw?.title === "string" && raw.title.trim() ? raw.title.trim().slice(0, 200) : "Untitled bibliography";
}

function styleOf(raw) {
  return typeof raw?.style === "string" && raw.style.trim() ? raw.style.trim().slice(0, 40) : "apa";
}

export async function handleBibliographyApi(request, env, url) {
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  if (!pathname.startsWith("/api/bibliographies")) return null;
  if (!env.DB) return bibJson({ ok: false, error: "storage_unavailable" }, 503);
  const method = request.method;
  const rest = pathname.slice("/api/bibliographies".length).replace(/^\//, "");
  const session = await readSession(request, env);
  if (!session?.email) return bibJson({ ok: false, error: "sign_in_required" }, 401);
  const ent = await studioAccount(env, session.email);
  if (!ent.allowed) return bibJson({ ok: false, error: "plan_required" }, 403);
  const account = session.email.toLowerCase();
  const now = new Date().toISOString();

  if (method === "GET" && !rest) {
    const rows = await env.DB
      .prepare("SELECT id, title, style, entries, created_at, updated_at FROM bibliographies WHERE account = ?1 ORDER BY updated_at DESC LIMIT 100")
      .bind(account)
      .all();
    const bibliographies = (rows.results ?? []).map((row) => {
      let entries = [];
      try {
        entries = JSON.parse(row.entries);
        if (!Array.isArray(entries)) entries = [];
      } catch {
        entries = [];
      }
      return { id: row.id, title: row.title, style: row.style, entries, createdAt: row.created_at, updatedAt: row.updated_at };
    });
    return bibJson({ ok: true, bibliographies });
  }

  if (method === "POST" && !rest) {
    let body = null;
    try {
      body = await request.json();
    } catch {
      return bibJson({ ok: false, error: "invalid_body" }, 400);
    }
    const entries = cleanEntries(body?.entries);
    if (!entries) return bibJson({ ok: false, error: "bad_entries" }, 400);
    const title = titleOf(body);
    const style = styleOf(body);
    const id = randomId();
    await env.DB
      .prepare("INSERT INTO bibliographies (id, account, title, style, entries, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
      .bind(id, account, title, style, JSON.stringify(entries), now, now)
      .run();
    return bibJson({ ok: true, bibliography: { id, title, style, entries, createdAt: now, updatedAt: now } });
  }

  if ((method === "PUT" || method === "PATCH") && rest) {
    let body = null;
    try {
      body = await request.json();
    } catch {
      return bibJson({ ok: false, error: "invalid_body" }, 400);
    }
    const entries = cleanEntries(body?.entries);
    if (!entries) return bibJson({ ok: false, error: "bad_entries" }, 400);
    const title = titleOf(body);
    const style = styleOf(body);
    const result = await env.DB
      .prepare("UPDATE bibliographies SET title = ?3, style = ?4, entries = ?5, updated_at = ?6 WHERE id = ?1 AND account = ?2")
      .bind(rest, account, title, style, JSON.stringify(entries), now)
      .run();
    if (!result.meta?.changes) return bibJson({ ok: false, error: "not_found" }, 404);
    return bibJson({ ok: true, bibliography: { id: rest, title, style, entries, updatedAt: now } });
  }

  if (method === "DELETE" && rest) {
    const result = await env.DB
      .prepare("DELETE FROM bibliographies WHERE id = ?1 AND account = ?2")
      .bind(rest, account)
      .run();
    if (!result.meta?.changes) return bibJson({ ok: false, error: "not_found" }, 404);
    return bibJson({ ok: true });
  }

  return bibJson({ ok: false, error: "method_not_allowed" }, 405);
}

import { readSession } from "./auth.mjs";
