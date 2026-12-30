// RC3.29: immutable archive of pre-launch QA identities. No records are deleted.
export const operationalSchema=[
 "CREATE TABLE IF NOT EXISTS staging_archived_staff (staff_id TEXT PRIMARY KEY REFERENCES admin_staff(id), archived_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
];
export const notArchived=column=>"NOT EXISTS (SELECT 1 FROM staging_archived_staff qa WHERE qa.staff_id="+column+")";
export const archivedStaff=async(db,id)=>!!await db.prepare('SELECT staff_id FROM staging_archived_staff WHERE staff_id=?').bind(id).first();
