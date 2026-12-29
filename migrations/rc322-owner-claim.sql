-- STAGING ONLY; stores consumed token digests, never credentials.
CREATE TABLE IF NOT EXISTS staging_owner_claims (digest TEXT PRIMARY KEY, consumed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
