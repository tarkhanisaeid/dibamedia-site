import {recordId} from './operations.js';
import {esc} from './media.js';
export async function requestEvidence(db,data,user){
 if(user.role!=='admin'||!user.email||!recordId(data.id)||data.confirm!=='yes'||typeof data.title!=='string'||!data.title.trim()||data.title.length>180||typeof data.instructions!=='string'||data.instructions.length>2000)throw new TypeError('Invalid evidence request');
 const result=await db.prepare("INSERT INTO membership_evidence_requests(id,inquiry_id,title,instructions,actor) SELECT ?,inquiry_id,?,?,? FROM membership_applications WHERE inquiry_id=? AND status IN ('review','needs_revision')").bind(crypto.randomUUID(),data.title.trim(),data.instructions.trim(),user.email,data.id).run();
 return result.meta.changes===1;
}
export function evidenceForm(row,user){
 if(!['review','needs_revision'].includes(row.status))return '';
 return '<form method="post" action="/admin/membership-applications/evidence"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="id" value="'+esc(row.inquiry_id)+'"><label>عنوان مدرک مورد نیاز<input name="title" required maxlength="180"></label><label>راهنمای ارائه مدرک<textarea name="instructions" maxlength="2000"></textarea></label><label><input type="checkbox" name="confirm" value="yes" required>تأیید درخواست مدرک</label><button>ثبت درخواست مدرک</button></form>';
}
