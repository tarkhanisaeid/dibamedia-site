import {recordId} from './operations.js';
import {esc} from './media.js';
const scope=" FROM crm_sales_agents s JOIN portal_accounts a ON a.partner_id=s.partner_id JOIN crm_partners p ON p.id=a.partner_id JOIN member_profiles m ON m.partner_id=a.partner_id WHERE s.partner_id=? AND a.session_hash=? AND a.enabled=1 AND a.expires>? AND s.status='active' AND p.stage='active' AND m.membership_status='active'";
const args=a=>[a.partner_id,a.session,Math.floor(Date.now()/1000)];
function guard(a){if(!recordId(a?.partner_id)||!a.session)throw new TypeError('Invalid member');}
function field(v,max,required=false){if(typeof v!=='string'||v.length>max||required&&!v.trim())throw new TypeError('Invalid field');return v.trim();}
export async function submitLead(db,d,a){
 guard(a);
 if(d.confirm!=='yes'||!['domestic','international'].includes(d.market))throw new TypeError('Invalid submission');
 const company=field(d.company,180,true),contact=field(d.contact,500),description=field(d.description,4000,true);
 const r=await db.prepare("INSERT INTO crm_sales_leads(id,agent_id,company,contact,description,market) SELECT ?,s.id,?,?,?,?"+scope+" AND (s.market='both' OR s.market=?) AND (SELECT COUNT(*) FROM crm_sales_leads l WHERE l.agent_id=s.id AND l.status='review')<20 AND (SELECT COUNT(*) FROM crm_sales_leads l WHERE l.agent_id=s.id AND l.created_at>=datetime('now','-1 day'))<10").bind(crypto.randomUUID(),company,contact,description,d.market,...args(a),d.market).run();
 return r.meta.changes===1;
}
export async function memberLeadPanel(db,a){
 guard(a);
 const agent=await db.prepare("SELECT s.id"+scope).bind(...args(a)).first();if(!agent)return '';
 const rows=(await db.prepare("SELECT l.company,l.status,l.created_at,l.review_note FROM crm_sales_leads l JOIN crm_sales_agents s ON s.id=l.agent_id JOIN portal_accounts a ON a.partner_id=s.partner_id JOIN crm_partners p ON p.id=a.partner_id JOIN member_profiles m ON m.partner_id=a.partner_id WHERE s.partner_id=? AND a.session_hash=? AND a.enabled=1 AND a.expires>? AND s.status='active' AND p.stage='active' AND m.membership_status='active' ORDER BY l.created_at DESC LIMIT 100").bind(...args(a)).all()).results;
 const labels={review:'در انتظار بررسی',approved:'تأییدشده',rejected:'ردشده'};
 return '<article><h2>معرفی مشتری جدید</h2><form method="post" action="/portal/sales/lead"><input type="hidden" name="csrf" value="'+esc(a.csrf)+'"><label>نام شرکت<input name="company" required maxlength="180"></label><label>راه ارتباطی کاری (اختیاری)<input name="contact" maxlength="500"></label><label>بازار<select name="market"><option value="domestic">داخلی</option><option value="international">بین‌المللی</option></select></label><label>شرح فرصت<textarea name="description" required maxlength="4000"></textarea></label><label><input type="checkbox" name="confirm" value="yes" required> مجاز به ارائه این اطلاعات کاری هستم.</label><button class="btn">ارسال برای بررسی</button></form><h2>سوابق معرفی مشتری</h2>'+rows.map(r=>'<p>'+esc(r.company)+' — '+esc(labels[r.status])+' · '+esc(r.review_note)+'</p>').join('')+'</article>';
}

export async function reviewLead(db,d,a){
 if(a?.role!=='admin'||typeof a.email!=='string'||!recordId(d.id)||!['approve','reject'].includes(d.decision))throw new TypeError('Invalid review');
 const note=field(d.note,4000,d.decision==='reject');
 if(d.decision==='reject'){
 const r=await db.prepare("UPDATE crm_sales_leads SET status='rejected',review_note=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='review'").bind(note,a.email,d.id).run();return {saved:r.meta.changes===1};
 }
 if(!recordId(d.opportunity_id))throw new TypeError('Invalid opportunity');
 const id=crypto.randomUUID();
 const r=await db.batch([
 db.prepare("INSERT INTO crm_sales_referrals(id,agent_id,opportunity_id,status,commission_bps,note,actor) SELECT ?,s.id,o.id,'approved',s.commission_bps,?,? FROM crm_sales_leads l JOIN crm_sales_agents s ON s.id=l.agent_id JOIN crm_partners p ON p.id=s.partner_id JOIN crm_opportunities o ON o.id=? WHERE l.id=? AND l.status='review' AND s.status='active' AND p.stage='active' AND o.market=l.market AND (s.market='both' OR s.market=o.market) AND o.stage IN ('identified','qualified','proposal','negotiation') AND NOT EXISTS(SELECT 1 FROM crm_sales_referrals WHERE opportunity_id=o.id)").bind(id,note,a.email,d.opportunity_id,d.id),
 db.prepare("UPDATE crm_sales_leads SET status='approved',opportunity_id=?,review_note=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='review' AND EXISTS(SELECT 1 FROM crm_sales_referrals WHERE id=?)").bind(d.opportunity_id,note,a.email,d.id,id)
 ]);
 return {saved:r[0].meta.changes===1&&r[1].meta.changes===1};
}
export async function adminLeadPanel(db,a){
 if(a?.role!=='admin')throw new TypeError('Invalid access');
 const rows=(await db.prepare("SELECT l.*,p.title AS agent_title FROM crm_sales_leads l JOIN crm_sales_agents s ON s.id=l.agent_id JOIN crm_partners p ON p.id=s.partner_id ORDER BY CASE WHEN l.status='review' THEN 0 ELSE 1 END,l.created_at DESC LIMIT 200").all()).results;
 const opportunities=(await db.prepare("SELECT o.id,o.title,o.market FROM crm_opportunities o WHERE o.stage IN ('identified','qualified','proposal','negotiation') AND NOT EXISTS(SELECT 1 FROM crm_sales_referrals r WHERE r.opportunity_id=o.id) ORDER BY o.title LIMIT 500").all()).results;
 return '<article><h2>صف بررسی مشتریان معرفی‌شده</h2><p>برای تأیید، ابتدا فرصت مناسب را در CRM ایجاد یا انتخاب کنید.</p><a href="/admin/opportunities">مدیریت فرصت‌ها</a>'+rows.map(l=>'<section><h3>'+esc(l.company)+'</h3><p>'+esc(l.agent_title)+' · '+esc(l.market)+' · '+esc(l.status)+'</p><p>'+esc(l.contact)+'</p><p>'+esc(l.description)+'</p>'+(l.status==='review'?'<form method="post" action="/admin/sales/lead-review"><input type="hidden" name="csrf" value="'+esc(a.csrf)+'"><input type="hidden" name="id" value="'+esc(l.id)+'"><label>فرصت مرتبط<select name="opportunity_id"><option value="">انتخاب کنید</option>'+opportunities.filter(o=>o.market===l.market).map(o=>'<option value="'+esc(o.id)+'">'+esc(o.title)+'</option>').join('')+'</select></label><label>بازخورد قابل مشاهده برای نماینده<textarea name="note" maxlength="4000"></textarea></label><button name="decision" value="approve">تأیید و اتصال</button> <button name="decision" value="reject">رد</button></form>':'<p>'+esc(l.review_note)+'</p>')+'</section>').join('')+'</article>';
}
