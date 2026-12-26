// Preview-only additive schema; deliberately not part of initializeStaff().
export const staffWorkSchema=[
 "CREATE TABLE IF NOT EXISTS staff_work_items (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('task','case')), title TEXT NOT NULL, summary TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES admin_staff(id), assigned_to TEXT NOT NULL REFERENCES admin_staff(id), stage TEXT NOT NULL CHECK(stage IN ('assigned','in_progress','submitted','approved')) DEFAULT 'assigned', revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
 "CREATE INDEX IF NOT EXISTS staff_work_manager_idx ON staff_work_items(created_by,updated_at,id)",
 "CREATE INDEX IF NOT EXISTS staff_work_assignee_idx ON staff_work_items(assigned_to,updated_at,id)",
 "CREATE TABLE IF NOT EXISTS staff_work_events (id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES staff_work_items(id), actor_id TEXT NOT NULL REFERENCES admin_staff(id), action TEXT NOT NULL CHECK(action IN ('create','reassign','start','submit','return','approve')), from_stage TEXT, to_stage TEXT NOT NULL, from_assignee TEXT, to_assignee TEXT NOT NULL REFERENCES admin_staff(id), item_revision INTEGER NOT NULL CHECK(item_revision>=1), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
 "CREATE UNIQUE INDEX IF NOT EXISTS staff_work_event_idx ON staff_work_events(item_id,item_revision)"
];
