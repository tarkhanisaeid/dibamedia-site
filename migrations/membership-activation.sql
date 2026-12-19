CREATE TABLE IF NOT EXISTS membership_enrollments (
 id TEXT PRIMARY KEY,
 inquiry_id TEXT NOT NULL UNIQUE REFERENCES membership_applications(inquiry_id),
 partner_id TEXT NOT NULL REFERENCES crm_partners(id),
 membership_type TEXT NOT NULL CHECK(membership_type IN ('network','project','governance')),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','ended')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS membership_one_current_per_type ON membership_enrollments(partner_id,membership_type) WHERE status IN ('active','suspended');
CREATE TABLE IF NOT EXISTS membership_enrollment_events (
 id TEXT PRIMARY KEY,
 enrollment_id TEXT NOT NULL REFERENCES membership_enrollments(id),
 previous_status TEXT CHECK(previous_status IS NULL OR previous_status IN ('active','suspended','ended')),
 next_status TEXT NOT NULL CHECK(next_status IN ('active','suspended','ended')),
 revision INTEGER NOT NULL,
 note TEXT NOT NULL CHECK(length(note) BETWEEN 1 AND 2000),
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(enrollment_id,revision)
);
