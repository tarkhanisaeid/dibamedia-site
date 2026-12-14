import {assets,markets,services,recordId,stages} from './operations.js';
import {esc} from './media.js';
const activeInquiry="status IN ('new','review','qualified','negotiation')";
const activeProject="stage IN ('assessment','planning','active')";
const ipCategory={animation:['animation','film'],publishing:['publishing'],game:['game'],character:['character'],product:['merchandise'],service:[],other:[]};
const memberCategory={animation:['animation','film'],publishing:['publishing'],game:['game'],character:['animation','publishing','manufacturing','services'],product:['manufacturing','distribution'],service:['services','animation','film','game'],other:[]};
const ipService={sales:['sales'],license:['licensing'],product:['product'],partner:['coproduction','investment']};
const memberService={sales:['retailer','platform','publisher'],license:['rights_owner'],product:['manufacturer','studio'],partner:['investor','agency','studio','platform']};
const opportunityKind={sales:'sell',license:'licensing',product:'product',partner:'partnership',strategy:'other',assessment:'other'};
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const ipSelect="SELECT i.id,i.revision,i.slug,i.title_fa AS title,i.category,i.markets AS market,i.cooperation,i.readiness,i.partner_id,p.revision AS partner_revision,m.revision AS member_revision FROM ip_catalog i LEFT JOIN crm_partners p ON p.id=i.partner_id LEFT JOIN member_profiles m ON m.partner_id=p.id WHERE i.status='published' AND (i.partner_id IS NULL OR (p.stage='active' AND (m.partner_id IS NULL OR m.membership_status<>'suspended')))";
const memberSelect="SELECT p.id,p.id AS partner_id,p.revision AS partner_revision,m.revision,m.slug,p.market,p.kind,json_extract(m.published,'$.name_fa') AS title,json_extract(m.published,'$.category') AS category,json_extract(m.published,'$.capacity_fa') AS capacity FROM member_profiles m JOIN crm_partners p ON p.id=m.partner_id WHERE m.membership_status='active' AND m.published IS NOT NULL AND p.stage='active'";
const bounded=500;
export function scoreMatch(inquiry,candidate,kind){
 const categories=(kind==='ip'?ipCategory:memberCategory)[inquiry.asset]||[];
 if(!categories.includes(candidate.category))return null;
 const reasons=[['حوزه فعالیت یا دارایی متناسب',45]];
 let market=0;
 if(['domestic','international','both'].includes(inquiry.market)&&['domestic','international','both'].includes(candidate.market)){
  if(inquiry.market===candidate.market||candidate.market==='both')market=25;
  else if(inquiry.market==='both')market=12;
  else return null; // known disjoint markets
 }
 reasons.push([market===25?'بازار سازگار':market===12?'پوشش بخشی از بازار':'بازار نامشخص؛ نیازمند بررسی',market]);
 const service=kind==='ip'?(ipService[inquiry.service]||[]).includes(candidate.cooperation):(memberService[inquiry.service]||[]).includes(candidate.kind);
 reasons.push([service?(kind==='ip'?'مدل همکاری ثبت‌شده متناسب':'نوع شریک متناسب با خدمت'):'مدل همکاری یا نوع شریک نیازمند بررسی',service?20:0]);
 const readiness=kind==='ip'?candidate.readiness==='complete':Boolean(candidate.capacity?.trim());
 reasons.push([kind==='ip'?(readiness?'اثر آماده عرضه':'آمادگی عرضه نیازمند بررسی'):(readiness?'ظرفیت همکاری در پروفایل ثبت شده':'ظرفیت همکاری نیازمند بررسی'),readiness?10:0]);
 return {...candidate,kind,score:reasons.reduce((s,r)=>s+r[1],0),reasons};
}
async function inquiryById(db,id){if(!recordId(id))throw new TypeError('Invalid inquiry');return db.prepare('SELECT id,revision,name,organization,asset,market,service,status FROM inquiries WHERE id=?').bind(id).first();}
async function projectFor(db,id){return db.prepare('SELECT id,title,stage,revision FROM crm_projects WHERE inquiry_id=?').bind(id).first();}
const available=r=>r&&['new','review','qualified','negotiation'].includes(r.status);
const projectOpen=p=>p&&['assessment','planning','active'].includes(p.stage);
async function candidates(db,r,kind){
 const categories=(kind==='ip'?ipCategory:memberCategory)[r.asset]||[];
 if(!categories.length)return {items:[],limited:false};
 const category=kind==='ip'?'i.category':"json_extract(m.published,'$.category')";
 const {results}=await db.prepare((kind==='ip'?ipSelect:memberSelect)+' AND '+category+' IN ('+categories.map(()=>'?').join(',')+') ORDER BY '+(kind==='ip'?'i.id':'p.id')+' LIMIT ?').bind(...categories,bounded+1).all();
 return {items:results.slice(0,bounded).map(x=>scoreMatch(r,x,kind)).filter(Boolean).sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title,'fa')||a.id.localeCompare(b.id)),limited:results.length>bounded};
}
function version(r,p,c){return [r.revision,p.revision,c.revision,c.partner_revision??'-',c.member_revision??'-'].join(':');}
export async function confirmMatch(db,data,actor){
 if(!recordId(data.inquiry_id)||!recordId(data.target_id)||!['ip','member'].includes(data.target_kind)||data.confirm!=='yes')throw new TypeError('Invalid match');
 const r=await inquiryById(db,data.inquiry_id),p=await projectFor(db,data.inquiry_id);
 if(!available(r)||!projectOpen(p))return {saved:false};
 const kind=data.target_kind,id=data.target_id;
 const source=await db.prepare((kind==='ip'?ipSelect:memberSelect)+' AND '+(kind==='ip'?'i.id':'p.id')+'=?').bind(id).first();
 const c=source&&scoreMatch(r,source,kind);
 if(!c||version(r,p,c)!==data.version)return {saved:false};
 const opportunityMarket=r.market==='both'&&['domestic','international'].includes(c.market)?c.market:r.market;
 const oid=crypto.randomUUID(),title=('تطبیق: '+c.title).slice(0,180),snapshot=JSON.stringify({version:'rules-v1',title:c.title,slug:c.slug,score:c.score,reasons:c.reasons,asset:r.asset,market:r.market,opportunityMarket,service:r.service});
 // Recheck revisions and current eligibility inside the write transaction. The
 // unique match key makes repeat submissions harmless, including concurrent ones.
 const guard=kind==='ip'?
  "EXISTS(SELECT 1 FROM ip_catalog i LEFT JOIN crm_partners p ON p.id=i.partner_id LEFT JOIN member_profiles m ON m.partner_id=p.id WHERE i.id=? AND i.revision=? AND i.status='published' AND (i.partner_id IS NULL OR (p.stage='active' AND (m.partner_id IS NULL OR m.membership_status<>'suspended'))) AND p.revision IS ? AND m.revision IS ?)":
  "EXISTS(SELECT 1 FROM crm_partners p JOIN member_profiles m ON m.partner_id=p.id WHERE p.id=? AND m.revision=? AND p.revision=? AND p.stage='active' AND m.membership_status='active' AND m.published IS NOT NULL)";
 const guardArgs=kind==='ip'?[id,c.revision,c.partner_revision??null,c.member_revision??null]:[id,c.revision,c.partner_revision];
 const out=await db.batch([
  db.prepare("INSERT INTO crm_opportunities(id,project_id,partner_id,title,market,kind,stage,notes) SELECT ?,?,?,?, ?,?,'identified',? WHERE EXISTS(SELECT 1 FROM inquiries WHERE id=? AND revision=? AND "+activeInquiry+") AND EXISTS(SELECT 1 FROM crm_projects WHERE id=? AND inquiry_id=? AND revision=? AND "+activeProject+") AND "+guard+" AND NOT EXISTS(SELECT 1 FROM commercial_matches WHERE inquiry_id=? AND target_kind=? AND target_id=?)").bind(oid,p.id,c.partner_id??null,title,opportunityMarket,opportunityKind[r.service]||'other','پیشنهاد تطبیق داخلی؛ حقوق، ظرفیت واقعی و شرایط معامله نیازمند بررسی است. امتیاز '+c.score+'/100',r.id,r.revision,p.id,r.id,p.revision,...guardArgs,r.id,kind,id),
  db.prepare('INSERT INTO commercial_matches(inquiry_id,target_kind,target_id,opportunity_id,score,snapshot,actor) SELECT ?,?,?,id,?,?,? FROM crm_opportunities WHERE id=?').bind(r.id,kind,id,c.score,snapshot,actor.email,oid),
  db.prepare("INSERT INTO crm_events(kind,record_id,stage,action,actor) SELECT 'opportunities',id,'identified','create',? FROM crm_opportunities WHERE id=?").bind(actor.email,oid)
 ]);
 return {saved:out[0].meta.changes===1,id:oid};
}
export async function matchingView(db,actor,params){
 const id=params.get('id');
 if(!id){
  const page=Number(params.get('page')||1);if(!Number.isInteger(page)||page<1||page>10000)throw new TypeError('Invalid page');
  const {results}=await db.prepare('SELECT id,name,organization,asset,market,service,status FROM inquiries WHERE '+activeInquiry+' ORDER BY created_at DESC,id LIMIT 31 OFFSET ?').bind((page-1)*30).all();
  return '<div class="titlebar"><div><h1>تطبیق تجاری</h1><p>درخواست‌های باز و پیشنهادهای اولیه بر اساس اطلاعات ثبت‌شده.</p></div></div><article><h2>درخواست‌های قابل بررسی</h2>'+(results.length?results.slice(0,30).map(r=>'<a class="track" href="/admin/matching?id='+esc(r.id)+'"><div><b>'+esc(r.organization||r.name)+'</b><p>'+esc(assets[r.asset])+' · '+esc(services[r.service])+' · '+esc(markets[r.market])+'</p></div><span>'+esc(stages[r.status])+'</span></a>').join(''):'<p>درخواست باز ثبت نشده است.</p>')+'<p>'+(page>1?'<a class="btn secondary" href="/admin/matching?page='+(page-1)+'">قبلی</a> ':'')+(results.length>30?'<a class="btn secondary" href="/admin/matching?page='+(page+1)+'">بعدی</a>':'')+'</p></article>';
 }
 const r=await inquiryById(db,id);if(!r)throw new TypeError('Unknown inquiry');
 const p=await projectFor(db,id);
 const {results:history}=await db.prepare('SELECT m.target_kind,m.target_id,m.score,m.snapshot,m.opportunity_id,o.title,o.stage FROM commercial_matches m JOIN crm_opportunities o ON o.id=m.opportunity_id WHERE m.inquiry_id=? ORDER BY m.created_at DESC LIMIT 100').bind(id).all();
 const seen=new Map(history.map(h=>[h.target_kind+':'+h.target_id,h]));
 const intro='<div class="titlebar"><div><h1>تطبیق تجاری</h1><p>'+esc(r.organization||r.name)+' · '+esc(assets[r.asset])+' · '+esc(markets[r.market])+' · '+esc(services[r.service])+'</p></div><a class="btn secondary" href="/admin/inquiries?id='+esc(id)+'">پرونده درخواست</a></div><article><h2>معیار امتیازدهی</h2><p>حوزه مرتبط ۴۵، سازگاری بازار ۲۵، مدل همکاری یا نوع شریک ۲۰ و آمادگی عرضه یا ثبت ظرفیت ۱۰ امتیاز. تطبیق صرفاً پیشنهاد اولیه برای بررسی کارشناس است، نه احتمال موفقیت یا تأیید حقوق و توان واقعی.</p><p>'+(p?'<a href="/admin/projects?id='+esc(p.id)+'">پروژه مرتبط: '+esc(p.title)+'</a>':'<a class="btn" href="/admin/projects?id=new&amp;inquiry='+esc(id)+'">ابتدا پروژه مرتبط بسازید</a>')+'</p></article>';
 const past='<article><h2>تطبیق‌های تأییدشده</h2>'+(history.length?history.map(h=>'<a class="track" href="/admin/opportunities?id='+esc(h.opportunity_id)+'"><b>'+esc(h.title)+'</b><span>'+h.score+'/100</span></a>').join(''):'<p>هنوز تطبیقی تأیید نشده است.</p>')+'</article>';
 if(!available(r))return intro+'<p class="notice">این درخواست بسته شده و امکان ایجاد تطبیق جدید ندارد.</p>'+past;
 const [ips,members]=await Promise.all([candidates(db,r,'ip'),candidates(db,r,'member')]);
 const block=(label,list)=>'<article><div class="panel-head"><h2>'+label+'</h2><span class="pill">'+list.items.length+' کاندید</span></div>'+(list.limited?'<p class="notice">بیش از ۵۰۰ رکورد مرتبط وجود دارد؛ این فهرست محدود به ۵۰۰ رکورد اول است.</p>':'')+(list.items.length>30?'<p class="hint">۳۰ پیشنهاد اول نمایش داده شده‌اند.</p>':'')+(list.items.length?list.items.slice(0,30).map(c=>{const h=seen.get(c.kind+':'+c.id);return '<div class="panel" style="margin:12px 0"><div class="panel-head"><h3><a href="'+(c.kind==='ip'?'/admin/catalog?id=':'/admin/members?id=')+esc(c.id)+'">'+esc(c.title)+'</a></h3><b dir="ltr">'+c.score+'/100</b></div><div style="height:8px;background:#dce4e0;border-radius:6px;margin:10px 0"><div style="height:8px;width:'+c.score+'%;background:#267b6c;border-radius:6px"></div></div><ul>'+c.reasons.map(([label,score])=>'<li>'+esc(label)+' — '+score+'</li>').join('')+'</ul>'+(h?'<a class="btn secondary" href="/admin/opportunities?id='+esc(h.opportunity_id)+'">مشاهده فرصت ثبت‌شده</a>':projectOpen(p)?'<form method="post" action="/admin/matching/confirm">'+hidden('csrf',actor.csrf)+hidden('inquiry_id',id)+hidden('target_kind',c.kind)+hidden('target_id',c.id)+hidden('version',version(r,p,c))+'<label><input type="checkbox" name="confirm" value="yes" required> تناسب جهت معامله، حقوق و ظرفیت را برای بررسی تجاری تأیید می‌کنم.</label><p><button>ثبت فرصت شناسایی‌شده</button></p></form>':'<p class="hint">برای ثبت فرصت، پروژه باز لازم است.</p>')+'</div>';}).join(''):'<p>پیشنهاد واجد شرایط یافت نشد. اطلاعات بانک IP و شبکه اعضا را تکمیل کنید.</p>')+'</article>';
 return intro+past+block('آثار و محصولات',ips)+block('اعضا و شرکت‌ها',members);
}
