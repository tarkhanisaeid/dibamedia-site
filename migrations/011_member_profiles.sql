CREATE TABLE IF NOT EXISTS member_profiles (
 partner_id TEXT PRIMARY KEY REFERENCES crm_partners(id),
 slug TEXT NOT NULL UNIQUE,
 membership_status TEXT NOT NULL CHECK(membership_status IN ('candidate','active','suspended')),
 draft TEXT NOT NULL CHECK(json_valid(draft)),
 published TEXT CHECK(published IS NULL OR json_valid(published)),
 revision INTEGER NOT NULL DEFAULT 0,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS member_profiles_status ON member_profiles(membership_status,slug);
