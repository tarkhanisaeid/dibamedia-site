CREATE TABLE IF NOT EXISTS portal_accounts (
 partner_id TEXT PRIMARY KEY REFERENCES crm_partners(id),
 credential_hash TEXT NOT NULL UNIQUE,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 session_hash TEXT UNIQUE,
 expires INTEGER NOT NULL DEFAULT 0,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS portal_submissions (
 id TEXT PRIMARY KEY,
 partner_id TEXT NOT NULL REFERENCES crm_partners(id),
 kind TEXT NOT NULL CHECK(kind IN ('profile','work')),
 target_id TEXT,
 base_revision INTEGER NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 state TEXT NOT NULL CHECK(state IN ('review','applying','accepted','rejected')),
 image_id TEXT, image_mime TEXT, image_data BLOB, image_bytes INTEGER NOT NULL DEFAULT 0,
 review_note TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS portal_submissions_partner ON portal_submissions(partner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS portal_submissions_state ON portal_submissions(state,created_at);
