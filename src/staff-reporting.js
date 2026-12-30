import {notArchived} from './staff-operational.js';
// RC3.28: reports from the same isolated records used by the operational forms.
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const live="EXISTS (SELECT 1 FROM admin_staff_sessions s JOIN admin_staff a ON a.id=s.staff_id WHERE s.token_digest=? AND s.staff_id=? AND s.revoked_at IS NULL AND datetime(s.expires_at)>CURRENT_TIMESTAMP AND a.status='active' AND a.role=?)";
const args=u=>[u.sessionDigest,u.id,u.role];
const manager=u=>u.role==='commercial_manager';
const crm=u=>manager(u)||u.role==='commercial_operator';
const fin=u=>manager(u)||u.role==='finance_officer';
const content=u=>u.role==='content_manager';
const rows=async(db,q,...p)=>(await db.prepare(q).bind(...p).all()).results;
const stageNames={new:'جدید',review:'بررسی',negotiation:'مذاکره',proposal:'پیشنهاد',won:'موفق',lost:'ناموفق',draft:'پیش‌نویس',ready:'آماده توافق',closed:'بسته‌شده',published:'منتشرشده در سامانه داخلی',withdrawn:'لغو انتشار',accepted:'پذیرفته‌شده',declined:'رد شده',assigned:'تخصیص‌یافته',in_progress:'در حال انجام',submitted:'ارسال‌شده',approved:'تأییدشده'};
const currency={IRT:'تومان',IRR:'ریال',USD:'دلار',EUR:'یورو'};
const n=x=>{try{return BigInt(x??0).toLocaleString('fa-IR')}catch{return '—'}};
const card=(title,value)=>'<section class="card"><span>'+esc(title)+'</span><strong class="value">'+esc(n(value))+'</strong></section>';
const table=(columns,records)=>'<div class="table-wrap"><table><thead><tr>'+columns.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+records.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const selectCount=async(db,q,a)=>Number((await db.prepare(q).bind(...a).first())?.n??0);
const cscope=u=>manager(u)?'owner_id':'assigned_to';
const fscope=u=>manager(u)?'owner_id':'finance_id';
const today=()=>new Date().toISOString().slice(0,10);
export const reportAllowed=u=>crm(u)||fin(u)||content(u)||u.role==='viewer';
const caseTotals="WITH paid AS (SELECT installment_id,SUM(amount) AS paid FROM staging_finance_payments GROUP BY installment_id), installments AS (SELECT i.case_id,SUM(i.amount) scheduled,SUM(COALESCE(p.paid,0)) collected,SUM(CASE WHEN i.due_date<date('now') THEN i.amount-COALESCE(p.paid,0) ELSE 0 END) overdue FROM staging_finance_installments i LEFT JOIN paid p ON p.installment_id=i.id GROUP BY i.case_id) ";
const financeQuery=caseTotals+"SELECT c.title,c.currency,CAST(c.amount AS TEXT) amount,CAST(COALESCE(i.scheduled,0) AS TEXT) scheduled,CAST(COALESCE(i.collected,0) AS TEXT) collected,CAST(c.amount-COALESCE(i.collected,0) AS TEXT) balance,CAST(COALESCE(i.overdue,0) AS TEXT) overdue FROM staging_finance_cases c LEFT JOIN installments i ON i.case_id=c.id WHERE c.";
const crmQuery="SELECT o.title,c.name customer,o.stage,o.currency,CAST(o.amount AS TEXT) amount,o.next_date,COALESCE(a.display_name,'') assignee FROM staging_crm_opportunities o JOIN staging_crm_customers c ON c.id=o.customer_id LEFT JOIN admin_staff a ON a.id=o.assigned_to WHERE o.";
const financeRows=(db,u,limit)=>rows(db,financeQuery+fscope(u)+'=? AND '+live+' ORDER BY c.title,c.id LIMIT ?',u.id,...args(u),limit);
const crmRows=(db,u,limit)=>rows(db,crmQuery+cscope(u)+'=? AND '+live+' ORDER BY o.next_date,o.id LIMIT ?',u.id,...args(u),limit);
const recordRows=(db,u,limit)=>rows(db,"SELECT title,kind,state,updated_at FROM staging_records WHERE "+(manager(u)?"owner_id=? AND kind IN ('members','contracts')":content(u)?"owner_id=? AND kind IN ('content','catalog')":"state='published' AND kind IN ('catalog','content') AND "+notArchived('staging_records.owner_id'))+" AND "+live+" ORDER BY updated_at DESC,id LIMIT ?",...(manager(u)||content(u)?[u.id]:[]),...args(u),limit);
export async function operationalCards(db,u){
 const a=args(u),out=[];
 if(crm(u)){
  const scope='o.'+cscope(u)+'=? AND '+live,bind=[u.id,...a];
  out.push(card('فرصت‌های تجاری باز',await selectCount(db,"SELECT COUNT(*) n FROM staging_crm_opportunities o WHERE o.stage NOT IN ('won','lost') AND "+scope,bind)));
  out.push(card('پیگیری‌های موعدرسیده',await selectCount(db,"SELECT COUNT(*) n FROM staging_crm_opportunities o WHERE o.stage NOT IN ('won','lost') AND o.next_date<>'' AND o.next_date<=date('now') AND "+scope,bind)));
  if(manager(u))out.push(card('مشتریان ثبت‌شده',await selectCount(db,'SELECT COUNT(*) n FROM staging_crm_customers WHERE owner_id=? AND '+live,bind)));
 }
 if(fin(u)){
  const sc='c.'+fscope(u)+'=? AND '+live,b=[u.id,...a];
  out.push(card('پرونده‌های مالی',await selectCount(db,'SELECT COUNT(*) n FROM staging_finance_cases c WHERE '+sc,b)),card('پرداخت‌های ثبت‌شده',await selectCount(db,'SELECT COUNT(*) n FROM staging_finance_payments p JOIN staging_finance_installments i ON i.id=p.installment_id JOIN staging_finance_cases c ON c.id=i.case_id WHERE '+sc,b)));
 }
 if(content(u)){
  out.push(card('پیش‌نویس‌های محتوا و آثار',await selectCount(db,"SELECT COUNT(*) n FROM staging_records WHERE owner_id=? AND kind IN ('content','catalog') AND state='draft' AND "+live,[u.id,...a])),card('رسانه‌های ثبت‌شده',await selectCount(db,'SELECT COUNT(*) n FROM staging_media_assets WHERE owner_id=? AND archived=0 AND '+live,[u.id,...a])));
 }
 if(u.role==='viewer'){
  for(const [k,l] of [['catalog','آثار منتشرشده'],['content','خبرهای منتشرشده']])out.push(card(l,await selectCount(db,"SELECT COUNT(*) n FROM staging_records WHERE kind=? AND state='published' AND "+notArchived('staging_records.owner_id')+" AND "+live,[k,...a])));
 }
 return out.join('');
}
const groups=(r,keys)=>{const map=new Map();for(const x of r){const v=map.get(x.currency)||Object.fromEntries(keys.map(k=>[k,0n]));for(const k of keys)v[k]+=BigInt(x[k]);map.set(x.currency,v)}return [...map].map(([c,v])=>[currency[c]||c,...keys.map(k=>n(v[k]))])};
const recordNames={members:'عضویت',contracts:'قرارداد',catalog:'اثر و محصول',content:'محتوا'};
export async function reportView(db,u){
 let out='<p><a href="/staff">میز کار</a></p><h1>گزارش‌های مدیریتی و پیگیری‌ها</h1><p>آمار از پرونده‌های مجاز همین محیط؛ مبالغ هر ارز جداگانه نمایش داده می‌شوند. سررسید بر مبنای تاریخ ثبت‌شده (UTC) است.</p><div class="cards">'+await operationalCards(db,u)+'</div>';
 if(crm(u)){
  const scope=cscope(u),summary=await rows(db,"SELECT stage,COUNT(*) n FROM staging_crm_opportunities WHERE "+scope+"=? AND "+live+" GROUP BY stage",u.id,...args(u));
  const due=await rows(db,crmQuery+scope+"=? AND o.stage NOT IN ('won','lost') AND o.next_date<>'' AND o.next_date<=date('now') AND "+live+' ORDER BY o.next_date,o.id LIMIT 100',u.id,...args(u));
  const totals=await rows(db,"SELECT currency,CAST(SUM(amount) AS TEXT) amount FROM staging_crm_opportunities WHERE "+scope+"=? AND stage NOT IN ('won','lost') AND "+live+" GROUP BY currency",u.id,...args(u));
  out+='<article><h2>قیف فرصت‌های تجاری</h2>'+table(['مرحله','تعداد'],Object.keys(stageNames).slice(0,6).map(s=>[stageNames[s],n(summary.find(x=>x.stage===s)?.n||0)]))+table(['واحد','ارزش فرصت‌های باز'],totals.map(x=>[currency[x.currency]||x.currency,n(x.amount)]))+'<h3>پیگیری‌های امروز و معوق (حداکثر ۱۰۰)</h3>'+table(['فرصت','مشتری','مسئول','تاریخ پیگیری'],due.map(x=>[x.title,x.customer,x.assignee,x.next_date]))+'<p><a href="/staff/crm">مدیریت فرصت‌ها</a> · <a href="/staff/reports/crm.csv">دریافت گزارش CSV</a></p></article>';
 }
 if(fin(u)){
  const totals=await rows(db,caseTotals+"SELECT c.currency,CAST(SUM(c.amount) AS TEXT) amount,CAST(SUM(COALESCE(i.scheduled,0)) AS TEXT) scheduled,CAST(SUM(COALESCE(i.collected,0)) AS TEXT) collected,CAST(SUM(c.amount-COALESCE(i.collected,0)) AS TEXT) balance,CAST(SUM(COALESCE(i.overdue,0)) AS TEXT) overdue FROM staging_finance_cases c LEFT JOIN installments i ON i.case_id=c.id WHERE c."+fscope(u)+'=? AND '+live+' GROUP BY c.currency',u.id,...args(u));
  const data=await financeRows(db,u,100);
  out+='<article><h2>مطالبات و سررسیدهای مالی</h2>'+table(['واحد','قرارداد','اقساط','وصول','مانده','معوق'],groups(totals,['amount','scheduled','collected','balance','overdue']))+table(['قرارداد','واحد','مبلغ','وصول','مانده','معوق'],data.map(x=>[x.title,currency[x.currency]||x.currency,n(x.amount),n(x.collected),n(x.balance),n(x.overdue)]))+'<p><a href="/staff/finance">مدیریت وصول</a> · <a href="/staff/reports/finance.csv">دریافت گزارش CSV</a></p></article>';
 }
 if(manager(u)){
  const due=await rows(db,"SELECT r.title,json_extract(j.value,'$.title') obligation,json_extract(j.value,'$.who') responsible,json_extract(j.value,'$.due') due FROM staging_records r JOIN staging_record_details d ON d.record_id=r.id JOIN json_each(d.payload,'$.obligations') j WHERE r.kind='contracts' AND r.owner_id=? AND json_extract(j.value,'$.status')='open' AND json_extract(j.value,'$.due')<=date('now') AND "+live+" ORDER BY due LIMIT 100",u.id,...args(u));
  out+='<article><h2>تعهدات قراردادی موعدرسیده</h2>'+table(['قرارداد','تعهد','مسئول','سررسید'],due.map(x=>[x.title,x.obligation,x.responsible,x.due]))+'<p><a href="/staff/records/contracts">مدیریت قراردادها</a></p></article>';
 }
 if(manager(u)||content(u)||u.role==='viewer'){
  const rr=await recordRows(db,u,100);
  out+='<article><h2>آخرین پرونده‌ها و محتوا (حداکثر ۱۰۰)</h2>'+table(['عنوان','نوع','وضعیت','به‌روزرسانی'],rr.map(x=>[x.title,recordNames[x.kind],stageNames[x.state]||x.state,x.updated_at]))+'<p><a href="/staff/reports/records.csv">دریافت گزارش CSV</a></p></article>';
 }
 return out;
}
// Quote every field and neutralize formula-leading characters (including whitespace).
const csvCell=x=>{let s=String(x??'');if(/^[\s\uFEFF]*[=+\-@]/u.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
export async function reportCsv(db,u,kind){
 let titles,data;
 if(kind==='crm'&&crm(u)){
  titles=['فرصت','مشتری','مرحله','واحد','ارزش','تاریخ پیگیری','مسئول'];data=(await crmRows(db,u,1001)).map(x=>[x.title,x.customer,stageNames[x.stage],x.currency,x.amount,x.next_date,x.assignee]);
 }else if(kind==='finance'&&fin(u)){
  titles=['قرارداد','واحد','مبلغ','اقساط','وصول','مانده','معوق'];data=(await financeRows(db,u,1001)).map(x=>[x.title,x.currency,x.amount,x.scheduled,x.collected,x.balance,x.overdue]);
 }else if(kind==='records'&&(manager(u)||content(u)||u.role==='viewer')){
  titles=['عنوان','نوع','وضعیت','به‌روزرسانی'];data=(await recordRows(db,u,1001)).map(x=>[x.title,recordNames[x.kind],stageNames[x.state]||x.state,x.updated_at]);
 }else return null;
 if(data.length>1000)return new Response('گزارش بیش از ۱۰۰۰ ردیف دارد؛ با مدیر سامانه هماهنگ کنید.',{status:413,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'}});
 return new Response('\uFEFF'+[titles,...data].map(r=>r.map(csvCell).join(',')).join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="dibamedia-'+kind+'-'+today()+'.csv"','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
}
