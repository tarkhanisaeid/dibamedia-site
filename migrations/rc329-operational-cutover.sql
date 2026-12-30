CREATE TABLE IF NOT EXISTS staging_archived_staff (staff_id TEXT PRIMARY KEY REFERENCES admin_staff(id), archived_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
-- Populate once at cutover from verified pre-launch sample identities.
-- Do not delete account records, files, or audit history.
