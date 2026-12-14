-- Internal, confirmed matching decisions only. No public data is created.
CREATE TABLE IF NOT EXISTS commercial_matches (
 inquiry_id TEXT NOT NULL REFERENCES inquiries(id),
 target_kind TEXT NOT NULL CHECK(target_kind IN ('ip','member')),
 target_id TEXT NOT NULL,
 opportunity_id TEXT NOT NULL UNIQUE REFERENCES crm_opportunities(id),
 score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 100),
 snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(inquiry_id,target_kind,target_id)
);
