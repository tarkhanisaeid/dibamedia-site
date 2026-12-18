import {evidenceForm} from './membership-evidence.js';
import {completionForm} from './membership-completion.js';
import {esc} from './media.js';
const types={network:'عضویت شبکه‌ای',project:'مشارکت پروژه‌ای',governance:'مشارکت در راهبری'};
const statuses={submitted:'ثبت‌شده',review:'در حال بررسی',needs_revision:'نیازمند تکمیل',approved:'تأیید پرونده',declined:'رد درخواست'};
const transitions={submitted:['review'],review:['needs_revision','approved','declined'],needs_revision:['review'],approved:[],declined:[]};
export async function reviewMembership(db,data,user){
 if(user.role!=='admin'||!user.email||!transitions[data.previous]?.includes(data.next)||typeof data.note!=='string'||!data.note.trim()||data.note.length>2000||data.confirm!=='yes')throw new TypeError('Invalid review');
 const result=await db.batch([
 db.prepare("INSERT INTO membership_review_events(inquiry_id,previous_status,next_status,note,actor) SELECT inquiry_id,status,?,?,? FROM membership_applications WHERE inquiry_id=? AND status=?").bind(data.next,data.note.trim(),user.email,data.id,data.previous),
 db.prepare("UPDATE membership_applications SET status=? WHERE inquiry_id=? AND status=?").bind(data.next,data.id,data.previous)
 ]);
 return result[1].meta.changes===1;
}
export async function membershipAdmin(db,user){
 if(user.role!=='admin')return '<h1>دسترسی محدود</h1>';
 const {results}=await db.prepare("SELECT m.*,i.organization,i.name,i.email FROM membership_applications m JOIN inquiries i ON i.id=m.inquiry_id ORDER BY m.created_at DESC LIMIT 100").all();
 const {results:events}=await db.prepare("SELECT e.* FROM membership_review_events e JOIN (SELECT inquiry_id FROM membership_applications ORDER BY created_at DESC LIMIT 100) m ON m.inquiry_id=e.inquiry_id ORDER BY e.id DESC").all();
 const {results:completions}=await db.prepare("SELECT c.*,r.response,r.created_at AS answered_at FROM membership_completion_requests c LEFT JOIN membership_completion_responses r ON r.request_id=c.id JOIN (SELECT inquiry_id FROM membership_applications ORDER BY created_at DESC LIMIT 100) m ON m.inquiry_id=c.inquiry_id ORDER BY c.created_at DESC").all();
 const completionHistory=id=>'<details><summary>درخواست‌های تکمیل و پاسخ متقاضی</summary>'+completions.filter(c=>c.inquiry_id===id).map(c=>'<article><p>'+esc(c.created_at)+' · '+esc(c.actor)+'</p><p style="white-space:pre-wrap">'+esc(c.message)+'</p><p>'+esc(c.status==='answered'?'پاسخ دریافت شد':c.status==='open'?'در انتظار پاسخ':'بسته شده')+'</p>'+(c.response?'<p>'+esc(c.answered_at)+'</p><p style="white-space:pre-wrap">'+esc(c.response)+'</p>':'')+'</article>').join('')+'</details>';
 const history=id=>'<details><summary>سوابق تصمیمات</summary>'+events.filter(e=>e.inquiry_id===id).map(e=>'<p>'+esc(e.created_at)+' · '+esc(e.actor)+' · '+esc(statuses[e.previous_status])+' ← '+esc(statuses[e.next_status])+'</p><p>'+esc(e.note)+'</p>').join('')+'</details>';
 return '<h1>پرونده‌های عضویت</h1><p>تأیید پرونده به معنای فعال‌سازی خودکار عضویت نیست.</p>'+ (results.length?results.map(r=>'<article><h2>'+esc(r.organization||r.legal_identity)+'</h2><p>'+esc(types[r.requested_type])+' · '+esc(statuses[r.status])+'</p><dl>'+[['شناسه پرونده',r.inquiry_id],['متقاضی',r.name],['ایمیل',r.email],['هویت حقوقی',r.legal_identity],['نماینده',r.representative],['ظرفیت‌ها',r.capabilities],['آورده',r.contribution]].map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v||'—')+'</dd>').join('')+'</dl>'+history(r.inquiry_id)+completionHistory(r.inquiry_id)+evidenceForm(r,user)+(completions.some(c=>c.inquiry_id===r.inquiry_id&&c.status==='open')?'':completionForm(r,user))+ (transitions[r.status].length?'<form method="post" action="/admin/membership-applications/review"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="id" value="'+esc(r.inquiry_id)+'"><input type="hidden" name="previous" value="'+esc(r.status)+'"><label>وضعیت جدید<select name="next">'+transitions[r.status].map(s=>'<option value="'+s+'">'+esc(statuses[s])+'</option>').join('')+'</select></label><label>نظر دبیرخانه<textarea name="note" required maxlength="2000"></textarea></label><label><input type="checkbox" name="confirm" value="yes" required>تأیید ثبت تصمیم</label><button>ثبت تصمیم</button></form>':'')+'</article>').join(''):'<p>هنوز پرونده‌ای ثبت نشده است.</p>');
}
