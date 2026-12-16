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
