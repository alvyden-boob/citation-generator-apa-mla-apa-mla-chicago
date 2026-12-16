-- Sign-in tables for the Pro bulk lane (Google, the site's only method).
-- shipsite_sessions is the contract QA also uses to sign a test buyer in:
-- one row per session, the cookie carries the token, the row keeps its
-- SHA-256 hex (token_hash) so a stolen database never holds a usable cookie.
-- Shipsite_plans is the Pro grant keyed by the signed-in account; the
-- payment tables themselves (shipsite_purchases, shipsite_applied_events)
-- are unchanged from migration 0002 — no payment behavior changes here.
-- Applied with:
--   npx wrangler d1 migrations apply DB --env preview --remote
--   npx wrangler d1 migrations apply DB --env production --remote

CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON shipsite_sessions (token_hash);

CREATE TABLE IF NOT EXISTS shipsite_plans (
  google_sub TEXT PRIMARY KEY,
  tier TEXT NOT NULL DEFAULT 'free',
  updated_at TEXT NOT NULL
);
