-- Cloud backup of a Pro visitor's reference list, keyed to the paid email.
CREATE TABLE IF NOT EXISTS reference_backups (
  email TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
