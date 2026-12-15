CREATE TABLE IF NOT EXISTS firms (
  id              INTEGER PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,          -- 'jane_street'
  name            TEXT NOT NULL,                 -- 'Jane Street'
  cognee_dataset  TEXT NOT NULL UNIQUE           -- 'firm_jane_street'
);

CREATE TABLE IF NOT EXISTS users (
  id              INTEGER PRIMARY KEY,
  firm_id         INTEGER NOT NULL REFERENCES firms(id),
  username        TEXT NOT NULL,
  display_name    TEXT NOT NULL,
  password_hash   TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (firm_id, username)
);

CREATE TABLE IF NOT EXISTS flags (
  id                  TEXT PRIMARY KEY,              -- crypto.randomUUID()
  firm_id             INTEGER NOT NULL REFERENCES firms(id),
  user_id             INTEGER NOT NULL REFERENCES users(id),
  ticker              TEXT NOT NULL,
  company_name        TEXT,
  aspect              TEXT NOT NULL,
  stance              TEXT NOT NULL,
  comment             TEXT,
  excerpt             TEXT NOT NULL,
  cognee_dataset      TEXT NOT NULL,
  kind                TEXT NOT NULL DEFAULT 'flag' CHECK (kind IN ('note','flag','correction')),
  status              TEXT NOT NULL CHECK (status IN ('indexing','stored','failed')),
  error               TEXT,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  corrects_record_id  TEXT                           -- set when kind = 'correction'
);
CREATE INDEX IF NOT EXISTS flags_firm_ticker ON flags (firm_id, ticker, created_at DESC);

-- One row per sample file loaded into Cognee by npm run seed:memory.
CREATE TABLE IF NOT EXISTS seed_log (
  path       TEXT PRIMARY KEY,
  dataset    TEXT NOT NULL,
  sha256     TEXT NOT NULL,
  stored_at  TEXT NOT NULL
);
