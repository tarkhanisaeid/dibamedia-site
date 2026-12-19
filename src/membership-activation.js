import {recordId} from './operations.js';
export async function activateMembership(db,data,user){
 if(user.role!=='admin'||!user.email||!recordId(data.id)||!recordId(data.partner_id)||data.confirm!=='yes'||typeof data.note!=='string'||!data.note.trim()||data.note.length>2000)throw new TypeError('Invalid activation');
 const id=crypto.randomUUID();
 const out=await db.batch([
 db.prepare("INSERT INTO membership_enrollments(id,inquiry_id,partner_id,membership_type,actor) SELECT ?,m.inquiry_id,p.id,m.requested_type,? FROM membership_applications m JOIN crm_partners p ON p.id=? WHERE m.inquiry_id=? AND m.status='approved' ON CONFLICT DO NOTHING").bind(id,user.email,data.partner_id,data.id),
 db.prepare("INSERT INTO membership_enrollment_events(id,enrollment_id,next_status,revision,note,actor) SELECT ?,id,'active',1,?,? FROM membership_enrollments WHERE id=?").bind(crypto.randomUUID(),data.note.trim(),user.email,id)
 ]);
 return out[0].meta.changes===1;
}
export async function changeEnrollment(db,data,user){
 const allowed={active:['suspended','ended'],suspended:['active','ended'],ended:[]};
 const revision=Number(data.revision);
 if(user.role!=='admin'||!user.email||!recordId(data.id)||!allowed[data.previous]?.includes(data.next)||!Number.isSafeInteger(revision)||revision<1||data.confirm!=='yes'||typeof data.note!=='string'||!data.note.trim()||data.note.length>2000)throw new TypeError('Invalid transition');
 const event=crypto.randomUUID();
 const out=await db.batch([
 db.prepare("INSERT INTO membership_enrollment_events(id,enrollment_id,previous_status,next_status,revision,note,actor) SELECT ?,id,status,?,revision+1,?,? FROM membership_enrollments WHERE id=? AND status=? AND revision=?").bind(event,data.next,data.note.trim(),user.email,data.id,data.previous,revision),
 db.prepare("UPDATE membership_enrollments SET status=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM membership_enrollment_events WHERE id=? AND enrollment_id=?)").bind(data.next,data.id,revision,event,data.id),
 db.prepare("UPDATE portal_accounts SET session_hash=NULL,expires=0 WHERE partner_id=(SELECT partner_id FROM membership_enrollments WHERE id=?) AND EXISTS(SELECT 1 FROM membership_enrollment_events WHERE id=?) AND NOT EXISTS(SELECT 1 FROM membership_enrollments e WHERE e.partner_id=portal_accounts.partner_id AND e.status='active')").bind(data.id,event)
 ]);
 return out[1].meta.changes===1;
}
