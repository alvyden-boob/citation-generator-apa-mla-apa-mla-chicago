-- Pro subscription state (Waffo guest selling). Applied to both D1
-- environments; the preview and production databases stay separate, so test
-- purchases in the preview never touch visitor rows.
CREATE TABLE IF NOT EXISTS shipsite_pay_checkouts (
  token TEXT PRIMARY KEY,
  tier TEXT NOT NULL,
  mode TEXT NOT NULL,
  sid TEXT,
  landing TEXT,
  ref TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_pay_orders (
  id TEXT PRIMARY KEY,
  token TEXT,
  tier TEXT NOT NULL,
  mode TEXT NOT NULL,
  status TEXT NOT NULL,
  email TEXT,
  subscription_id TEXT,
  period_end TEXT,
  amount_usd REAL,
  provider TEXT NOT NULL DEFAULT 'waffo',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pay_orders_token ON shipsite_pay_orders (token, updated_at);

-- Webhook deduplication on (eventType, eventId), the pair the provider says
-- is stable.
CREATE TABLE IF NOT EXISTS shipsite_pay_events (
  event_key TEXT PRIMARY KEY,
  received_at TEXT NOT NULL
);
