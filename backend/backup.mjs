// Cloud backup (Pro): the reference list a Pro visitor keeps beyond their device.
// The entitlement is the one the pricing contract grants Pro and the free plan lacks:
// a paid email (from the Waffo webhook, status paid, period not ended) may store and
// restore its list; everyone else gets plan_required so the UI can show the offer.

function paidFor(env, email) {
  const db = env.DB;
  if (!db || !email) return Promise.resolve(false);
  return db
    .prepare(
      "SELECT period_end FROM shipsite_orders WHERE email = ? AND status = 'paid' ORDER BY created_at DESC LIMIT 1",
    )
    .first(email)
    .then((row) => {
      if (!row) return false;
      return !row.period_end || new Date(row.period_end) > new Date();
    })
    .catch(() => false);
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function handleBackupApi(request, env, url, pathname) {
  if (pathname !== "/api/backup") return null;
  const email = String(url.searchParams.get("email") ?? "").trim().toLowerCase();
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 200;
  const method = request.method;

  if (method === "GET") {
    if (!emailOk) return json({ error: "bad_email" }, 400);
    const paid = await paidFor(env, email);
    if (!paid) return json({ error: "plan_required" }, 403);
    try {
      const row = await env.DB.prepare("SELECT data, updated_at FROM reference_backups WHERE email = ?").first(email);
      if (!row) return json({ entries: null, updatedAt: null });
      return json({ entries: JSON.parse(row.data), updatedAt: row.updated_at });
    } catch {
      return json({ error: "storage_error" }, 500);
    }
  }

  if (method === "POST") {
    let payload;
    try {
      payload = await request.json();
    } catch {
      return json({ error: "bad_json" }, 400);
    }
    const bodyEmail = String(payload?.email ?? "").trim().toLowerCase();
    if (!emailOk || bodyEmail !== email) return json({ error: "bad_email" }, 400);
    const entries = payload?.entries;
    if (!Array.isArray(entries)) return json({ error: "bad_entries" }, 400);
    if (entries.length > 500) return json({ error: "too_many_entries" }, 413);
    const data = JSON.stringify(entries);
    if (data.length > 900_000) return json({ error: "too_large" }, 413);
    const paid = await paidFor(env, email);
    if (!paid) return json({ error: "plan_required" }, 403);
    const now = new Date().toISOString();
    try {
      await env.DB.prepare(
        "INSERT INTO reference_backups (email, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
      )
        .bind(email, data, now)
        .run();
      return json({ ok: true, updatedAt: now, count: entries.length });
    } catch {
      return json({ error: "storage_error" }, 500);
    }
  }

  return json({ error: "method_not_allowed" }, 405);
}
