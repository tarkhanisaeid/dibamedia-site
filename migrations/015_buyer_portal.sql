CREATE TABLE IF NOT EXISTS buyer_accounts (
 inquiry_id TEXT PRIMARY KEY REFERENCES inquiries(id),
 credential_hash TEXT NOT NULL UNIQUE,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 session_hash TEXT UNIQUE,
 expires INTEGER NOT NULL DEFAULT 0,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS buyer_requests (
 inquiry_id TEXT PRIMARY KEY REFERENCES inquiries(id),
 account_id TEXT NOT NULL REFERENCES buyer_accounts(inquiry_id),
 ip_id TEXT REFERENCES ip_catalog(id),
 title_snapshot TEXT NOT NULL DEFAULT '',
 public_note TEXT NOT NULL DEFAULT '',
 note_revision INTEGER NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS buyer_requests_account ON buyer_requests(account_id,created_at DESC);
CREATE TABLE IF NOT EXISTS buyer_favorites (
 account_id TEXT NOT NULL REFERENCES buyer_accounts(inquiry_id),
 ip_id TEXT NOT NULL REFERENCES ip_catalog(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(account_id,ip_id)
);
