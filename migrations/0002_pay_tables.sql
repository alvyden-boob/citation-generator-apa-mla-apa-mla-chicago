-- Tables the payment backend (backend/pay.mjs) reads and writes.
-- shipsite_purchases: one row per buyer (guest model keyed by the buyer
-- cookie identity), upserted on every webhook event.
CREATE TABLE IF NOT EXISTS shipsite_purchases (
  buyer_identity TEXT PRIMARY KEY,
  order_id TEXT,
  tier TEXT,
  status TEXT,
  amount_usd REAL,
  period_end TEXT,
  buyer_email TEXT,
  last_event TEXT,
  updated_at TEXT
);

-- Idempotency: webhook event ids already applied, so Waffo's retries (and
-- its duplicate-delivery quirk) never record a purchase twice.
CREATE TABLE IF NOT EXISTS shipsite_applied_events (
  id TEXT PRIMARY KEY,
  applied_at TEXT
);
