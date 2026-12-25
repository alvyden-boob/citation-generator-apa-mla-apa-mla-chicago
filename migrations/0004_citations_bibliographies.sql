-- Migration 0004 — pricing contract monetization/1.3.
--
-- A Bulk Pack is now 500 bulk citations that never expire ($9.99 one-time)
-- instead of one 50-source run. Legacy credit rows (citations_total IS NULL)
-- keep their old value of one capped run: the consume path treats a NULL
-- total as 50 citations, so an existing buyer's pack keeps working.
ALTER TABLE shipsite_credits ADD COLUMN citations_total INTEGER;
ALTER TABLE shipsite_credits ADD COLUMN citations_used INTEGER NOT NULL DEFAULT 0;

-- Monthly bulk citation counters for Pro/Studio subscriptions, keyed by the
-- signed-in account email (bulk generation requires sign-in). A new month
-- starts a fresh counter row; no scheduled reset job exists to forget.
CREATE TABLE IF NOT EXISTS bulk_usage (
  account TEXT NOT NULL,
  month TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account, month)
);

-- Studio's cloud-saved bibliographies (backend-contract.md). entries holds
-- the citation fields and provenance of each source, so a saved list can be
-- re-formatted in any style on load.
CREATE TABLE IF NOT EXISTS bibliographies (
  id TEXT PRIMARY KEY,
  account TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Untitled bibliography',
  style TEXT NOT NULL DEFAULT 'apa',
  entries TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS bibliographies_account_idx ON bibliographies (account, updated_at);
