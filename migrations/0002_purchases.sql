-- The purchase store for /pricing (Pro, $4.99/month with a 7-day trial).
-- One row per completed order the payment webhook applies; the plan a session
-- reads comes from here (via the order's account id) and from the buyer cookie.
-- Applied with:
--   npx wrangler d1 migrations apply DB --env preview --remote
--   npx wrangler d1 migrations apply DB --env production --remote

CREATE TABLE IF NOT EXISTS shipsite_accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL DEFAULT '',
  provider_customer_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_orders (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  tier_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider TEXT NOT NULL DEFAULT 'waffo',
  provider_order_id TEXT NOT NULL DEFAULT '',
  provider_customer_id TEXT NOT NULL DEFAULT '',
  provider_subscription_id TEXT NOT NULL DEFAULT '',
  provider_payment_id TEXT NOT NULL DEFAULT '',
  provider_invoice_id TEXT NOT NULL DEFAULT '',
  session_id TEXT NOT NULL DEFAULT '',
  sfr TEXT NOT NULL DEFAULT '',
  offer_id TEXT NOT NULL DEFAULT '',
  variant TEXT NOT NULL DEFAULT '',
  moment TEXT NOT NULL DEFAULT '',
  amount_usd REAL,
  period_end TEXT,
  canceled_at TEXT,
  refunded_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_account ON shipsite_orders (account_id);
CREATE INDEX IF NOT EXISTS idx_orders_session ON shipsite_orders (session_id);
CREATE INDEX IF NOT EXISTS idx_orders_email ON shipsite_orders (email);

CREATE TABLE IF NOT EXISTS shipsite_webhook_events (
  id TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

-- Sign-in sessions. The cookie carries the raw token; the row stores only its
-- SHA-256 hex, so a database read never yields a usable session.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL DEFAULT '',
  user_sub TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
