import {esc} from './media.js';
const types={network:'عضویت شبکه‌ای',project:'مشارکت پروژه‌ای',governance:'مشارکت در راهبری'};
const statuses={submitted:'ثبت‌شده',review:'در حال بررسی',needs_revision:'نیازمند تکمیل',approved:'تأیید پرونده',declined:'رد درخواست'};
export async function membershipAdmin(db,user){
 if(user.role!=='admin')return '<h1>دسترسی محدود</h1>';
 const {results}=await db.prepare("SELECT m.*,i.organization,i.name,i.email FROM membership_applications m JOIN inquiries i ON i.id=m.inquiry_id ORDER BY m.created_at DESC LIMIT 100").all();
 return '<h1>پرونده‌های عضویت</h1><p>تأیید پرونده به معنای فعال‌سازی خودکار عضویت نیست.</p>'+ (results.length?results.map(r=>'<article><h2>'+esc(r.organization||r.legal_identity)+'</h2><p>'+esc(types[r.requested_type])+' · '+esc(statuses[r.status])+'</p><dl>'+[['شناسه پرونده',r.inquiry_id],['متقاضی',r.name],['ایمیل',r.email],['هویت حقوقی',r.legal_identity],['نماینده',r.representative],['ظرفیت‌ها',r.capabilities],['آورده',r.contribution]].map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v||'—')+'</dd>').join('')+'</dl></article>').join(''):'<p>هنوز پرونده‌ای ثبت نشده است.</p>');
}
