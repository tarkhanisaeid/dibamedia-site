// Staged schema: not executed automatically until deployment migration is reviewed.
export const staffSchema=[
 "CREATE TABLE IF NOT EXISTS admin_staff (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, display_name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('commercial_manager','commercial_operator','content_manager','finance_officer','viewer')), status TEXT NOT NULL DEFAULT 'disabled' CHECK(status IN ('active','disabled')), credential_digest TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_login_at TEXT, revision INTEGER NOT NULL DEFAULT 1)",
 "CREATE TABLE IF NOT EXISTS admin_staff_sessions (token_digest TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES admin_staff(id) ON DELETE CASCADE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, expires_at TEXT NOT NULL, revoked_at TEXT)",
 "CREATE INDEX IF NOT EXISTS admin_staff_sessions_staff ON admin_staff_sessions(staff_id,expires_at)",
 "CREATE TABLE IF NOT EXISTS admin_staff_audit (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, action TEXT NOT NULL, target_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS admin_staff_login_limits (bucket_key TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL CHECK(attempts>=1))",
 "CREATE INDEX IF NOT EXISTS admin_staff_login_limits_expiry ON admin_staff_login_limits(expires_at)"
];
