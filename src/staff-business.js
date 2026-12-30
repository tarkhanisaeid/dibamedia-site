// RC3.27 — isolated CRM and contract receivables, not a payment processor.
import {validWorkId as idOK} from './staff-work.js';
export const businessSchema=[
 "CREATE TABLE IF NOT EXISTS staging_crm_customers(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES admin_staff(id), name TEXT NOT NULL, contact TEXT NOT NULL, notes TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1)",
 "CREATE TABLE IF NOT EXISTS staging_crm_opportunities(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES admin_staff(id), customer_id TEXT NOT NULL REFERENCES staging_crm_customers(id), title TEXT NOT NULL, stage TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>=0), currency TEXT NOT NULL, next_date TEXT NOT NULL, assigned_to TEXT REFERENCES admin_staff(id), contract_id TEXT REFERENCES staging_records(id), revision INTEGER NOT NULL DEFAULT 1)",
 "CREATE TABLE IF NOT EXISTS staging_crm_interactions(id TEXT PRIMARY KEY, opportunity_id TEXT NOT NULL REFERENCES staging_crm_opportunities(id), actor_id TEXT NOT NULL REFERENCES admin_staff(id), event_date TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
 "CREATE TABLE IF NOT EXISTS staging_finance_cases(id TEXT PRIMARY KEY, contract_id TEXT NOT NULL UNIQUE REFERENCES staging_records(id), owner_id TEXT NOT NULL REFERENCES admin_staff(id), finance_id TEXT NOT NULL REFERENCES admin_staff(id), title TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), currency TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS staging_finance_installments(id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES staging_finance_cases(id), label TEXT NOT NULL, due_date TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0))",
 "CREATE TABLE IF NOT EXISTS staging_finance_payments(id TEXT PRIMARY KEY, installment_id TEXT NOT NULL REFERENCES staging_finance_installments(id), amount INTEGER NOT NULL CHECK(amount>0), paid_date TEXT NOT NULL, reference TEXT NOT NULL, UNIQUE(installment_id,reference))",
 "CREATE INDEX IF NOT EXISTS staging_crm_owner ON staging_crm_opportunities(owner_id,assigned_to)",
 "CREATE INDEX IF NOT EXISTS staging_crm_timeline ON staging_crm_interactions(opportunity_id,event_date)",
 "CREATE INDEX IF NOT EXISTS staging_finance_owner ON staging_finance_cases(finance_id,owner_id)",
 "CREATE INDEX IF NOT EXISTS staging_finance_due ON staging_finance_installments(case_id,due_date)"
];
const manager=u=>u.role==='commercial_manager', operator=u=>u.role==='commercial_operator', finance=u=>u.role==='finance_officer';
export const businessAllowed=(u,k)=>k==='crm'?(manager(u)||operator(u)):(k==='finance'&&(manager(u)||finance(u)));
export const businessFields={customer:['name','contact','notes'],edit_customer:['id','revision','name','contact','notes'],opportunity:['customer','title','stage','amount','currency','next_date','assignee','contract'],edit_opportunity:['id','revision','customer','title','stage','amount','currency','next_date','assignee','contract'],interaction:['id','event_date','note'],handoff:['contract','officer'],reassign_finance:['id','current','officer'],installment:['id','label','due_date','amount'],payment:['id','paid_date','amount','reference']};
const live="EXISTS(SELECT 1 FROM admin_staff_sessions s JOIN admin_staff a ON a.id=s.staff_id WHERE s.token_digest=? AND s.staff_id=? AND s.revoked_at IS NULL AND datetime(s.expires_at)>CURRENT_TIMESTAMP AND a.status='active' AND a.role=?)";
const args=u=>[u.sessionDigest,u.id,u.role];
const stages=[['new','جدید'],['review','بررسی'],['negotiation','مذاکره'],['proposal','پیشنهاد'],['won','موفق'],['lost','ناموفق']];
const currencies=[['IRT','تومان'],['IRR','ریال'],['USD','دلار'],['EUR','یورو']];
const valid=(v,n,min=0)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=n;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const amount=(v,zero=false)=>typeof v==='string'&&/^(0|[1-9]\d{0,14})$/.test(v)&&(zero||+v>0);
const revision=v=>typeof v==='string'&&/^\d+$/.test(v)&&Number.isSafeInteger(+v)&&+v>0;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const input=(k,l,v='',t='text')=>'<label>'+l+'<input name="'+k+'" type="'+t+'" value="'+esc(v)+'"></label>';
const select=(k,l,choices,v='')=>'<label>'+l+'<select name="'+k+'">'+choices.map(([id,n])=>'<option value="'+esc(id)+'"'+(id===v?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>';
const form=(u,k,a,body,label)=>'<form method="post" action="/staff/'+k+'/'+a+'">'+hidden('csrf',u.csrf)+body+'<button>'+label+'</button></form>';
const list=async(db,q,...a)=>(await db.prepare(q).bind(...a).all()).results;
const changed=async(db,q,...a)=>(await db.prepare(q).bind(...a).run()).meta.changes===1;
const staffRole="EXISTS(SELECT 1 FROM admin_staff WHERE id=? AND role=? AND status='active')";
const money=(n,c)=>esc(Number(n).toLocaleString('fa-IR'))+' '+esc(currencies.find(x=>x[0]===c)?.[1]||c);
export function businessLinks(u){return (businessAllowed(u,'crm')?'<p><a href="/staff/crm">مدیریت مشتریان و فرصت‌های تجاری</a></p>':'')+(businessAllowed(u,'finance')?'<p><a href="/staff/finance">اقساط، وصول و مانده قرارداد</a></p>':'');}
export async function businessAction(db,u,k,a,d){
 if(!businessAllowed(u,k))return false;
 const uuid=crypto.randomUUID();
 if(k==='crm'&&manager(u)&&['customer','edit_customer'].includes(a)){
  if(!valid(d.name,160,1)||!valid(d.contact,200)||!valid(d.notes,2000))return false;
  const vals=[d.name.trim(),d.contact.trim(),d.notes.trim()];
  if(a==='customer')return changed(db,"INSERT INTO staging_crm_customers(id,owner_id,name,contact,notes) SELECT ?,?,?,?,? WHERE "+live,uuid,u.id,...vals,...args(u));
  if(!idOK(d.id)||!revision(d.revision))return false;
  return changed(db,"UPDATE staging_crm_customers SET name=?,contact=?,notes=?,revision=revision+1 WHERE id=? AND owner_id=? AND revision=? AND "+live,...vals,d.id,u.id,+d.revision,...args(u));
 }
 if(k==='crm'&&manager(u)&&['opportunity','edit_opportunity'].includes(a)){
  if(!idOK(d.customer)||!valid(d.title,160,1)||!stages.some(x=>x[0]===d.stage)||!amount(d.amount,true)||!currencies.some(x=>x[0]===d.currency)||(d.next_date&&!date(d.next_date))||(d.assignee&&!idOK(d.assignee))||(d.contract&&!idOK(d.contract)))return false;
  const guard="EXISTS(SELECT 1 FROM staging_crm_customers WHERE id=? AND owner_id=?) AND (?='' OR "+staffRole+") AND (?='' OR EXISTS(SELECT 1 FROM staging_records WHERE id=? AND kind='contracts' AND owner_id=?)) AND "+live;
  const vals=[d.customer,d.title.trim(),d.stage,+d.amount,d.currency,d.next_date,d.assignee||null,d.contract||null];
  const guardArgs=[d.customer,u.id,d.assignee,d.assignee,'commercial_operator',d.contract,d.contract,u.id,...args(u)];
  if(a==='opportunity')return changed(db,"INSERT INTO staging_crm_opportunities(id,owner_id,customer_id,title,stage,amount,currency,next_date,assigned_to,contract_id) SELECT ?,?,?,?,?,?,?,?,?,? WHERE "+guard,uuid,u.id,...vals,...guardArgs);
  if(!idOK(d.id)||!revision(d.revision))return false;
  return changed(db,"UPDATE staging_crm_opportunities SET customer_id=?,title=?,stage=?,amount=?,currency=?,next_date=?,assigned_to=?,contract_id=?,revision=revision+1 WHERE id=? AND owner_id=? AND revision=? AND "+guard,...vals,d.id,u.id,+d.revision,...guardArgs);
 }
 if(k==='crm'&&a==='interaction'&&(manager(u)||operator(u))){
  if(!idOK(d.id)||!date(d.event_date)||!valid(d.note,2000,1))return false;
  return changed(db,"INSERT INTO staging_crm_interactions(id,opportunity_id,actor_id,event_date,note) SELECT ?,id,?,?,? FROM staging_crm_opportunities WHERE id=? AND "+(manager(u)?'owner_id':'assigned_to')+"=? AND "+live,uuid,u.id,d.event_date,d.note.trim(),d.id,u.id,...args(u));
 }
 if(k==='finance'&&a==='handoff'&&manager(u)){
  if(!idOK(d.contract)||!idOK(d.officer))return false;
  const amt="CAST(json_extract(d.payload,'$.amount') AS INTEGER)",cur="json_extract(d.payload,'$.currency')";
  return changed(db,"INSERT OR IGNORE INTO staging_finance_cases(id,contract_id,owner_id,finance_id,title,amount,currency) SELECT ?,r.id,r.owner_id,?,r.title,"+amt+","+cur+" FROM staging_records r JOIN staging_record_details d ON d.record_id=r.id WHERE r.id=? AND r.owner_id=? AND r.kind='contracts' AND r.state IN ('ready','closed') AND "+amt+" BETWEEN 1 AND 999999999999999 AND "+cur+" IN ('IRT','IRR','USD','EUR') AND "+staffRole+" AND "+live,uuid,d.officer,d.contract,u.id,d.officer,'finance_officer',...args(u));
 }
 if(k==='finance'&&a==='reassign_finance'&&manager(u)){
  if(!idOK(d.id)||!idOK(d.current)||!idOK(d.officer)||d.current===d.officer)return false;
  return changed(db,"UPDATE staging_finance_cases SET finance_id=? WHERE id=? AND owner_id=? AND finance_id=? AND "+staffRole+" AND "+live,d.officer,d.id,u.id,d.current,d.officer,'finance_officer',...args(u));
 }
 if(k==='finance'&&a==='installment'&&finance(u)){
  if(!idOK(d.id)||!valid(d.label,160,1)||!date(d.due_date)||!amount(d.amount))return false;
  return changed(db,"INSERT INTO staging_finance_installments(id,case_id,label,due_date,amount) SELECT ?,c.id,?,?,? FROM staging_finance_cases c WHERE c.id=? AND c.finance_id=? AND COALESCE((SELECT SUM(amount) FROM staging_finance_installments WHERE case_id=c.id),0)+?<=c.amount AND "+live,uuid,d.label.trim(),d.due_date,+d.amount,d.id,u.id,+d.amount,...args(u));
 }
 if(k==='finance'&&a==='payment'&&finance(u)){
  if(!idOK(d.id)||!date(d.paid_date)||!amount(d.amount)||!valid(d.reference,160,1))return false;
  return changed(db,"INSERT OR IGNORE INTO staging_finance_payments(id,installment_id,amount,paid_date,reference) SELECT ?,i.id,?,?,? FROM staging_finance_installments i JOIN staging_finance_cases c ON c.id=i.case_id WHERE i.id=? AND c.finance_id=? AND COALESCE((SELECT SUM(amount) FROM staging_finance_payments WHERE installment_id=i.id),0)+?<=i.amount AND "+live,uuid,+d.amount,d.paid_date,d.reference.trim(),d.id,u.id,+d.amount,...args(u));
 }
 return false;
}
export async function businessView(db,u,k){
 let out='<p><a href="/staff">بازگشت به میز کار</a></p>'+businessLinks(u);
 if(k==='crm'){
  out+='<h1>مدیریت مشتریان و فرصت‌های تجاری</h1>';
  let customers=[],operators=[],contracts=[];
  const customerForm=c=>input('name','مشتری',c.name)+input('contact','راه تماس',c.contact)+input('notes','یادداشت',c.notes);
  if(manager(u)){
   customers=await list(db,'SELECT * FROM staging_crm_customers WHERE owner_id=? AND '+live+' ORDER BY name LIMIT 100',u.id,...args(u));
   operators=await list(db,"SELECT id,display_name FROM admin_staff WHERE role='commercial_operator' AND status='active' AND "+live+' LIMIT 100',...args(u));
   contracts=await list(db,"SELECT id,title FROM staging_records WHERE kind='contracts' AND owner_id=? AND "+live+' LIMIT 100',u.id,...args(u));
   out+='<article><h2>ثبت مشتری</h2>'+form(u,k,'customer',customerForm({}),'افزودن مشتری')+customers.map(c=>'<details><summary>'+esc(c.name)+'</summary>'+form(u,k,'edit_customer',hidden('id',c.id)+hidden('revision',c.revision)+customerForm(c),'ذخیره مشتری')+'</details>').join('')+'</article>';
  }
  const oppForm=o=>select('customer','مشتری',customers.map(c=>[c.id,c.name]),o.customer_id)+input('title','عنوان فرصت',o.title)+select('stage','مرحله',stages,o.stage)+input('amount','ارزش برآوردی',o.amount??0,'number')+select('currency','واحد',currencies,o.currency)+input('next_date','پیگیری بعدی',o.next_date,'date')+select('assignee','مسئول',[['','بدون مسئول'],...operators.map(c=>[c.id,c.display_name])],o.assigned_to)+select('contract','قرارداد مرتبط',[['','بدون قرارداد'],...contracts.map(c=>[c.id,c.title])],o.contract_id);
  if(manager(u)&&customers.length)out+='<article><h2>فرصت جدید</h2>'+form(u,k,'opportunity',oppForm({}),'افزودن فرصت')+'</article>';
  const opps=await list(db,'SELECT o.*,c.name AS customer_name,c.contact FROM staging_crm_opportunities o JOIN staging_crm_customers c ON c.id=o.customer_id WHERE o.'+(manager(u)?'owner_id':'assigned_to')+'=? AND '+live+' ORDER BY o.next_date LIMIT 100',u.id,...args(u));
  const timeline=await list(db,'SELECT * FROM (SELECT i.opportunity_id,i.event_date,i.note,ROW_NUMBER() OVER(PARTITION BY i.opportunity_id ORDER BY i.event_date DESC,i.created_at DESC) AS rn FROM staging_crm_interactions i JOIN staging_crm_opportunities o ON o.id=i.opportunity_id WHERE o.'+(manager(u)?'owner_id':'assigned_to')+'=? AND '+live+') WHERE rn<=30',u.id,...args(u));
  for(const o of opps){
   const events=timeline.filter(e=>e.opportunity_id===o.id);
   out+='<article><h2>'+esc(o.title)+'</h2><p>'+esc(o.customer_name)+' · '+esc(o.contact)+' · '+esc(stages.find(s=>s[0]===o.stage)?.[1])+' · '+money(o.amount,o.currency)+' · پیگیری: '+esc(o.next_date||'—')+'</p>';
   if(manager(u))out+='<details><summary>ویرایش، تخصیص و اتصال قرارداد</summary>'+form(u,k,'edit_opportunity',hidden('id',o.id)+hidden('revision',o.revision)+oppForm(o),'ذخیره فرصت')+'</details>';
   out+='<h3>سوابق مذاکره و پیگیری</h3>'+events.map(e=>'<p>'+esc(e.event_date)+' — '+esc(e.note)+'</p>').join('')+form(u,k,'interaction',hidden('id',o.id)+input('event_date','تاریخ',new Date().toISOString().slice(0,10),'date')+input('note','شرح پیگیری'),'ثبت پیگیری')+'</article>';
  }
  return out+(opps.length?'':'<p>هنوز فرصتی ثبت یا تخصیص نشده است.</p>');
 }
 out+='<h1>اقساط، وصول و مانده قرارداد</h1><p>دفتر پیگیری مطالبات؛ ثبت وصول به معنی انتقال پول یا سند رسمی حسابداری نیست. مبالغ واگذاری‌شده از قرارداد آماده دریافت می‌شوند.</p>';
 let officers=[];
 if(manager(u)){
  const contracts=await list(db,"SELECT r.id,r.title FROM staging_records r JOIN staging_record_details d ON d.record_id=r.id WHERE r.owner_id=? AND r.kind='contracts' AND r.state IN ('ready','closed') AND NOT EXISTS(SELECT 1 FROM staging_finance_cases c WHERE c.contract_id=r.id) AND "+live+' LIMIT 100',u.id,...args(u));
  officers=await list(db,"SELECT id,display_name FROM admin_staff WHERE status='active' AND role='finance_officer' AND "+live+' LIMIT 100',...args(u));
  if(contracts.length&&officers.length)out+='<article><h2>ارجاع قرارداد به مسئول مالی</h2>'+form(u,k,'handoff',select('contract','قرارداد',contracts.map(c=>[c.id,c.title]))+select('officer','مسئول مالی',officers.map(c=>[c.id,c.display_name])),'ارجاع قرارداد')+'</article>';
 }
 const cases=await list(db,'SELECT * FROM staging_finance_cases WHERE '+(manager(u)?'owner_id':'finance_id')+'=? AND '+live+' LIMIT 100',u.id,...args(u));
 const scope=manager(u)?'owner_id':'finance_id';
 const allItems=await list(db,'SELECT i.*,COALESCE((SELECT SUM(amount) FROM staging_finance_payments p WHERE p.installment_id=i.id),0) AS paid FROM staging_finance_installments i JOIN staging_finance_cases c ON c.id=i.case_id WHERE c.'+scope+'=? AND '+live+' ORDER BY due_date',u.id,...args(u));
 const allPayments=await list(db,'SELECT * FROM (SELECT p.installment_id,p.paid_date,p.reference,p.amount,ROW_NUMBER() OVER(PARTITION BY p.installment_id ORDER BY p.paid_date DESC) AS rn FROM staging_finance_payments p JOIN staging_finance_installments i ON i.id=p.installment_id JOIN staging_finance_cases c ON c.id=i.case_id WHERE c.'+scope+'=? AND '+live+') WHERE rn<=100',u.id,...args(u));
 for(const c of cases){
  const items=allItems.filter(i=>i.case_id===c.id);
  const planned=items.reduce((n,i)=>n+i.amount,0),paid=items.reduce((n,i)=>n+i.paid,0),today=new Date().toISOString().slice(0,10),overdue=items.filter(i=>i.due_date<today).reduce((n,i)=>n+i.amount-i.paid,0);
  out+='<article><h2>'+esc(c.title)+'</h2><p>مبلغ قرارداد: '+money(c.amount,c.currency)+' · برنامه اقساط: '+money(planned,c.currency)+' · وصول: '+money(paid,c.currency)+' · مانده: '+money(c.amount-paid,c.currency)+' · معوق: '+money(overdue,c.currency)+'</p>';
  if(manager(u)&&officers.length)out+=form(u,k,'reassign_finance',hidden('id',c.id)+hidden('current',c.finance_id)+select('officer','تغییر مسئول مالی',officers.map(x=>[x.id,x.display_name]),c.finance_id),'تخصیص مجدد');
  for(const i of items){
   out+='<h3>'+esc(i.label)+'</h3><p>سررسید '+esc(i.due_date)+' · مبلغ '+money(i.amount,c.currency)+' · باقی‌مانده '+money(i.amount-i.paid,c.currency)+'</p>';
   const payments=allPayments.filter(p=>p.installment_id===i.id);
   out+=payments.map(p=>'<p>'+esc(p.paid_date)+' · '+esc(p.reference)+' · '+money(p.amount,c.currency)+'</p>').join('');
   if(finance(u)&&i.paid<i.amount)out+=form(u,k,'payment',hidden('id',i.id)+input('paid_date','تاریخ وصول',today,'date')+input('amount','مبلغ','','number')+input('reference','مرجع ثبت وصول'),'ثبت وصول');
  }
  if(finance(u)&&planned<c.amount)out+=form(u,k,'installment',hidden('id',c.id)+input('label','عنوان قسط')+input('due_date','سررسید','','date')+input('amount','مبلغ','','number'),'ثبت قسط');
  out+='</article>';
 }
 return out+(cases.length?'':'<p>هنوز پرونده مالی ارجاع نشده است.</p>');
}
