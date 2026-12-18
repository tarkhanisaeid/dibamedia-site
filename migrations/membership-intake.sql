CREATE TABLE IF NOT EXISTS membership_applications (
 inquiry_id TEXT PRIMARY KEY REFERENCES inquiries(id),
 requested_type TEXT NOT NULL CHECK(requested_type IN ('network','project','governance')),
 legal_identity TEXT NOT NULL,
 representative TEXT NOT NULL,
 capabilities TEXT NOT NULL,
 contribution TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','review','needs_revision','approved','declined')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS membership_document_acceptances (
 inquiry_id TEXT NOT NULL REFERENCES membership_applications(inquiry_id),
 document_id TEXT NOT NULL REFERENCES consortium_documents(id),
 document_version INTEGER NOT NULL CHECK(document_version>0),
 accepted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(inquiry_id,document_id)
);
CREATE INDEX IF NOT EXISTS membership_applications_status ON membership_applications(status,created_at);
CREATE TABLE IF NOT EXISTS membership_review_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 inquiry_id TEXT NOT NULL REFERENCES membership_applications(inquiry_id),
 previous_status TEXT NOT NULL,
 next_status TEXT NOT NULL,
 note TEXT NOT NULL,
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
