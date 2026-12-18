import {recordId} from './operations.js';
import {esc} from './media.js';
export async function requestCompletion(db,data,user){
 if(user.role!=='admin'||!user.email||!recordId(data.id)||data.confirm!=='yes'||typeof data.message!=='string'||!data.message.trim()||data.message.length>2000)throw new TypeError('Invalid completion request');
 const result=await db.prepare("INSERT INTO membership_completion_requests(id,inquiry_id,message,actor) SELECT ?,inquiry_id,?,? FROM membership_applications WHERE inquiry_id=? AND status='needs_revision' AND NOT EXISTS(SELECT 1 FROM membership_completion_requests WHERE inquiry_id=? AND status='open')").bind(crypto.randomUUID(),data.message.trim(),user.email,data.id,data.id).run();
 return result.meta.changes===1;
}
export function completionForm(row,user){
 if(row.status!=='needs_revision')return '';
 return '<form method="post" action="/admin/membership-applications/completion"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="id" value="'+esc(row.inquiry_id)+'"><label>درخواست تکمیل اطلاعات (قابل مشاهده برای متقاضی)<textarea name="message" required maxlength="2000"></textarea></label><label><input type="checkbox" name="confirm" value="yes" required>تأیید نمایش این پیام به متقاضی</label><button>ثبت درخواست تکمیل</button></form>';
}
