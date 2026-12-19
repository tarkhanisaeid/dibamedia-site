-- Private evidence metadata; no references to public media.
CREATE TABLE IF NOT EXISTS membership_evidence_requests (
 id TEXT PRIMARY KEY,
 inquiry_id TEXT NOT NULL REFERENCES membership_applications(inquiry_id),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 180),
 instructions TEXT NOT NULL DEFAULT '',
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','submitted','accepted','rejected','withdrawn'))
);
CREATE TABLE IF NOT EXISTS membership_evidence_files (
 id TEXT PRIMARY KEY,
 request_id TEXT NOT NULL REFERENCES membership_evidence_requests(id),
 filename TEXT NOT NULL,
 mime_type TEXT NOT NULL CHECK(mime_type IN ('application/pdf','image/jpeg','image/png')),
 byte_size INTEGER NOT NULL CHECK(byte_size BETWEEN 1 AND 2097152),
 sha256 TEXT NOT NULL,
 content BLOB NOT NULL CHECK(length(content)=byte_size),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS membership_evidence_by_application ON membership_evidence_requests(inquiry_id,status);
CREATE INDEX IF NOT EXISTS membership_evidence_by_request ON membership_evidence_files(request_id);

CREATE TABLE IF NOT EXISTS membership_evidence_access (
 inquiry_id TEXT PRIMARY KEY REFERENCES membership_applications(inquiry_id),
 credential_hash TEXT NOT NULL CHECK(length(credential_hash)=64),
 expires INTEGER NOT NULL,
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS membership_evidence_reviews (
 id TEXT PRIMARY KEY,
 request_id TEXT NOT NULL REFERENCES membership_evidence_requests(id),
 decision TEXT NOT NULL CHECK(decision IN ('accepted','rejected')),
 note TEXT NOT NULL CHECK(length(note) BETWEEN 1 AND 2000),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS membership_evidence_revisions (
 request_id TEXT PRIMARY KEY REFERENCES membership_evidence_requests(id),
 previous_request_id TEXT NOT NULL UNIQUE REFERENCES membership_evidence_requests(id)
);
