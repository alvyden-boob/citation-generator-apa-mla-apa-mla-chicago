-- Pay backend state: one entitlement row per buyer identity, and the Waffo
-- webhook events already applied (idempotent replay protection).
CREATE TABLE IF NOT EXISTS shipsite_purchases (
  buyer_identity TEXT PRIMARY KEY,
  order_id TEXT,
  tier TEXT NOT NULL DEFAULT 'pro',
  status TEXT NOT NULL,
  amount_usd REAL,
  period_end TEXT,
  buyer_email TEXT,
  last_event TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_purchases_order ON shipsite_purchases (order_id);
CREATE TABLE IF NOT EXISTS shipsite_applied_events (
  id TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);
