-- Separate applicant-visible requests from confidential review notes.
CREATE TABLE IF NOT EXISTS membership_completion_requests (
 id TEXT PRIMARY KEY,
 inquiry_id TEXT NOT NULL REFERENCES membership_applications(inquiry_id),
 message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 2000),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','answered','closed'))
);
CREATE TABLE IF NOT EXISTS membership_completion_responses (
 request_id TEXT PRIMARY KEY REFERENCES membership_completion_requests(id),
 response TEXT NOT NULL CHECK(length(response) BETWEEN 1 AND 4000),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS membership_one_open_completion ON membership_completion_requests(inquiry_id) WHERE status='open';
