-- Bulk Pack ($6 one-time buy-out): one credit = one bulk run of up to 50
-- lines, never expires, no subscription. Credits live in their own table so
-- buying one never touches an active subscription row (shipsite_purchases is
-- keyed by buyer_identity alone — a credit upsert there would clobber it).
CREATE TABLE IF NOT EXISTS shipsite_credits (
  buyer_identity TEXT,
  order_id TEXT,
  status TEXT,
  amount_usd REAL,
  buyer_email TEXT,
  last_event TEXT,
  updated_at TEXT,
  PRIMARY KEY (buyer_identity, order_id)
);
