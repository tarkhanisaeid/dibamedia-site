import {crm,definition,table,getRecord,today} from './crm.js';
import {recordId,markets} from './operations.js';
import {esc} from './media.js';
import {hidden} from './editor-view.js';
const url=(kind,id)=>'/admin/'+kind+(id?'?id='+encodeURIComponent(id):'');
const link=(kind,id,label)=>'<a href="'+url(kind,id)+'">'+esc(label)+'</a>';
const btn=(href,label,secondary=false)=>'<a class="btn '+(secondary?'secondary':'')+'" href="'+esc(href)+'">'+esc(label)+'</a>';
const badge=(kind,stage)=>'<span class="pill '+(['active','won','signed','completed','done','in_execution'].includes(stage)?'pub':['onhold','assessment','todo','draft','identified'].includes(stage)?'pending':'')+'">'+esc(definition(kind).fields.stage.options[stage])+'</span>';
const options=(o,current)=>Object.entries(o).map(([k,v])=>'<option value="'+esc(k)+'" '+(k===current?'selected':'')+'>'+esc(v)+'</option>').join('');
const dt=d=>esc(String(d||'').slice(0,10)||'—');
const rowTitle=r=>r.title||r.name;
const queryFor=k=>k==='inquiries'?'SELECT id,name,organization FROM inquiries':'SELECT id,title FROM '+table(k);
async function relationOptions(db,k,current,onlyProject){
 const where=k==='opportunities'&&onlyProject?' WHERE project_id=?':'';
 const {results}=await db.prepare(queryFor(k)+where+' ORDER BY '+(k==='inquiries'?'created_at DESC':'title COLLATE NOCASE')+' LIMIT 500').bind(...(where?[onlyProject]:[])).all();
 if(current&&!results.some(r=>r.id===current)){const r=await db.prepare(queryFor(k)+' WHERE id=?').bind(current).first();if(r)results.unshift(r);}
 return Object.fromEntries(results.map(r=>[r.id,r.title||[r.organization,r.name].filter(Boolean).join(' · ')]));
}
async function field(db,key,f,r,isNew,kind){
 const v=r[key]??(f.options&&f.required?Object.keys(f.options)[0]:'');
 if(f.type==='ref'){
  const choices=await relationOptions(db,f.kind,v,kind==='tasks'&&key==='opportunity_id'?r.project_id:null);
  if(f.immutable&&!isNew)return '<div class="field"><label>'+esc(f.label)+'</label><p>'+(v?link(f.kind,v,choices[v]||v):'—')+'</p>'+hidden(key,v)+'</div>';
  return '<div class="field"><label>'+esc(f.label)+'<select name="'+key+'" '+(f.required?'required':'')+'><option value="">'+(f.required?'انتخاب کنید':'بدون ارتباط')+'</option>'+options(choices,v)+'</select></label>'+(f.required&&!Object.keys(choices).length?'<p class="hint">ابتدا '+link(f.kind,'new',definition(f.kind).singular+' جدید')+' ایجاد کنید.</p>':'')+'</div>';
 }
 let control;
 if(f.options)control='<select name="'+key+'" '+(f.required?'required':'')+'>'+(!f.required?'<option value="">—</option>':'')+options(f.options,v)+'</select>';
 else if(f.type==='textarea')control='<textarea name="'+key+'" maxlength="'+f.max+'" rows="6" dir="auto">'+esc(v)+'</textarea>';
 else control='<input name="'+key+'" type="'+(['date','email'].includes(f.type)?f.type:'text')+'" '+(f.required?'required ':'')+(f.max?'maxlength="'+f.max+'" ':'')+(f.type==='amount'?'inputmode="decimal" ':'')+'dir="'+(['date','email','amount'].includes(f.type)?'ltr':'auto')+'" value="'+esc(v)+'">';
 return '<div class="field"><label>'+esc(f.label)+(f.type==='date'?' (میلادی)':'')+control+'</label></div>';
}
async function related(db,kind,r){
 const spec=kind==='projects'?[['opportunities','project_id','project'],['tasks','project_id','project']]:kind==='partners'?[['opportunities','partner_id','partner']]:kind==='opportunities'?[['contracts','opportunity_id','opportunity'],['tasks','opportunity_id','opportunity']]:[];
 const blocks=[];
 for(const [k,col,param] of spec){
  const {results}=await db.prepare('SELECT id,title,stage FROM '+table(k)+' WHERE '+col+'=? ORDER BY updated_at DESC LIMIT 30').bind(r.id).all();
  blocks.push('<article><div class="panel-head"><h2>'+definition(k).label+'</h2>'+btn(url(k,'new')+'&'+param+'='+r.id,'+ ثبت '+definition(k).singular,true)+'</div>'+(results.length?results.map(x=>'<a class="track" href="'+url(k,x.id)+'"><b>'+esc(x.title)+'</b>'+badge(k,x.stage)+'</a>').join(''):'<div class="empty">هنوز مورد مرتبطی ثبت نشده است.</div>')+'</article>');
 }
 return blocks.join('');
}
export async function crmView(db,actor,kind,params){
 const def=definition(kind),id=params.get('id'),notice=params.get('done')==='1'?'<p class="notice">تغییرات ثبت شد.</p>':'';
 if(id){
  let r={},isNew=id==='new';
  if(!isNew){r=await getRecord(db,kind,id);if(!r)return '<h1>رکورد پیدا نشد</h1>'+btn(url(kind),'بازگشت');}
  else{
   for(const [param,key,k] of [['inquiry','inquiry_id','inquiries'],['project','project_id','projects'],['partner','partner_id','partners'],['opportunity','opportunity_id','opportunities']]){
    const v=params.get(param);if(!v||!def.fields[key])continue;
    if(!recordId(v))throw new TypeError('Invalid related record');
    const source=await db.prepare('SELECT * FROM '+(k==='inquiries'?'inquiries':table(k))+' WHERE id=?').bind(v).first();if(!source)throw new TypeError('Unknown related record');
    r[key]=source.id;
    if(k==='inquiries'){
     const existing=await db.prepare('SELECT id,title FROM crm_projects WHERE inquiry_id=?').bind(v).first();if(existing)return '<h1>این پرونده قبلاً به پروژه متصل شده است</h1>'+btn(url('projects',existing.id),existing.title);
     Object.assign(r,{title:'تجاری‌سازی · '+(source.organization||source.name),market:source.market,asset:source.asset,service:source.service,notes:source.description});
    }
    if(source.market&&def.fields.market)r.market=source.market;
    if(kind==='tasks'&&k==='opportunities')r.project_id=source.project_id;
   }
  }
  const controls=await Promise.all(Object.entries(def.fields).map(([key,f])=>field(db,key,f,r,isNew,kind)));
  const history=isNew?[]:(await db.prepare('SELECT stage,action,created_at FROM crm_events WHERE kind=? AND record_id=? ORDER BY id DESC LIMIT 50').bind(kind,id).all()).results;
  let matchPanel='';
  if(!isNew&&kind==='opportunities'){
   matchPanel='<article><h2>اتاق مذاکره</h2>'+btn('/admin/deal-room?id='+encodeURIComponent(id),'ورود به اتاق مذاکره')+'</article>';
   const m=await db.prepare('SELECT inquiry_id,target_kind,target_id,score,snapshot FROM commercial_matches WHERE opportunity_id=?').bind(id).first();
   if(m){const snap=JSON.parse(m.snapshot);matchPanel+='<article><h2>منشأ فرصت: تطبیق تجاری</h2><p><a href="'+(m.target_kind==='ip'?'/admin/catalog?id=':'/admin/members?id=')+esc(m.target_id)+'">'+esc(snap.title)+'</a> · '+m.score+'/100</p><ul>'+snap.reasons.map(([label,score])=>'<li>'+esc(label)+' — '+score+'</li>').join('')+'</ul><p class="hint">این اطلاعات تصویر ثبت‌شده در زمان تأیید اولیه است، نه ارزیابی جدید یا تأیید معامله.</p>'+btn('/admin/matching?id='+m.inquiry_id,'مشاهده پرونده تطبیق',true)+'</article>';}
  }
  if(!isNew&&kind==='projects'&&r.inquiry_id)matchPanel='<article><h2>تطبیق تجاری</h2>'+btn('/admin/matching?id='+r.inquiry_id,'پیشنهادهای مرتبط با درخواست',true)+'</article>';
  return notice+'<div class="titlebar"><div><h1>'+esc(isNew?'ثبت '+def.singular+' جدید':rowTitle(r))+'</h1><p>'+esc(def.hint)+'</p></div>'+btn(url(kind),'بازگشت به '+def.label,true)+'</div><div class="split"><div><article><form method="post" action="'+url(kind)+'/save">'+hidden('csrf',actor.csrf)+hidden('id',isNew?'':r.id)+hidden('revision',r.revision??0)+'<div class="crm-fields">'+controls.join('')+'</div><button>ذخیره '+def.singular+'</button></form></article>'+matchPanel+(!isNew?await related(db,kind,r):'')+'</div><aside class="panel"><h2>تاریخچه تغییرات</h2>'+(isNew?'<p class="hint">پس از ذخیره اولیه، تاریخچه و ارتباط‌ها فعال می‌شوند.</p>':history.map(x=>'<div class="track"><div>'+badge(kind,x.stage)+'<small style="display:block">'+(x.action==='create'?'ثبت اولیه':'به‌روزرسانی')+'</small></div><small>'+dt(x.created_at)+'</small></div>').join(''))+'<p class="hint">اطلاعات این بخش فقط برای مدیر قابل مشاهده است.</p></aside></div>';
 }
 const stage=params.get('stage')||'all',q=(params.get('q')||'').trim(),pn=Number(params.get('page')||1);
 if((stage!=='all'&&!Object.hasOwn(def.fields.stage.options,stage))||q.length>120||!Number.isInteger(pn)||pn<1||pn>10000)throw new TypeError('Invalid filters');
 if(kind==='tasks'&&params.get('view')==='calendar'){
  const month=params.get('month')||today().slice(0,7);
  if(!/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month))throw new TypeError('Invalid month');
  const [y,m]=month.split('-').map(Number), first=new Date(Date.UTC(y,m-1,1)), days=new Date(Date.UTC(y,m,0)).getUTCDate(), offset=(first.getUTCDay()+1)%7;
  const fmt=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone:'UTC',day:'numeric',month:'long'});
  const shift=n=>new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7);
  const filter=(stage==='all'?"stage IN ('todo','doing')":"stage=?")+(q?' AND instr(lower(title),lower(?))>0':'');
  const values=[month+'-01',month+'-'+String(days).padStart(2,'0'),...(stage==='all'?[]:[stage]),...(q?[q]:[])];
  const {results}=await db.prepare('SELECT id,title,due_on,owner FROM crm_tasks WHERE due_on BETWEEN ? AND ? AND '+filter+' ORDER BY due_on,id LIMIT 1001').bind(...values).all();
  const cells=Array.from({length:offset},()=>'<div></div>');
  for(let i=1;i<=days;i++){
   const date=month+'-'+String(i).padStart(2,'0'), items=results.slice(0,1000).filter(t=>t.due_on===date);
   cells.push('<div style="border:1px solid #8885;border-radius:8px;padding:8px;min-height:95px;overflow-wrap:anywhere"><b>'+i+'</b> <small>'+esc(fmt.format(new Date(date+'T12:00:00Z')))+'</small>'+items.slice(0,4).map(t=>'<p style="margin:5px 0">'+link(kind,t.id,t.title)+'</p>').join('')+(items.length>4?'<small>+'+(items.length-4)+' اقدام دیگر</small>':'')+'</div>');
  }
  const nav=n=>url(kind)+'?'+new URLSearchParams({view:'calendar',month:shift(n),stage,q}).toString();
  return '<div class="titlebar"><div><h1>تقویم سررسیدهای تجاری</h1><p>ماه میلادی با نمایش معادل شمسی هر روز · '+esc(month)+'</p></div>'+btn(url(kind)+'?view=agenda','برنامه پیگیری',true)+'</div><article><div class="actions">'+btn(nav(-1),'ماه قبل',true)+btn(nav(1),'ماه بعد',true)+btn(url(kind,'new'),'+ اقدام جدید')+'</div>'+(results.length>1000?'<p class="hint">نمایش محدود به ۱۰۰۰ اقدام است.</p>':'')+'<div style="overflow-x:auto"><div style="display:grid;grid-template-columns:repeat(7,minmax(105px,1fr));gap:6px;min-width:735px;margin-top:16px">'+['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'].map(d=>'<b>'+d+'</b>').join('')+cells.join('')+'</div></div></article>';
 }
 if(kind==='tasks'&&params.get('view')==='agenda'){
  const d=today(), groups=[['overdue','سررسید گذشته',"due_on<>'' AND due_on<?"],['today','امروز',"due_on=?"],['upcoming','روزهای آینده',"due_on>?"],['undated','بدون سررسید',"due_on=''"]];
  const blocks=await Promise.all(groups.map(async ([key,label,condition])=>{
   const args=key==='undated'?[]:[d];
   const filter=(stage==='all'?"stage IN ('todo','doing')":"stage=?")+' AND '+condition+(q?' AND instr(lower(title),lower(?))>0':'');
   const values=[...(stage==='all'?[]:[stage]),...args,...(q?[q]:[])];
   const count=await db.prepare('SELECT count(*) AS n FROM crm_tasks WHERE '+filter).bind(...values).first();
   const {results}=await db.prepare('SELECT id,title,owner,due_on,priority,opportunity_id FROM crm_tasks WHERE '+filter+' ORDER BY due_on, CASE WHEN priority=\'high\' THEN 0 ELSE 1 END,id LIMIT 30').bind(...values).all();
   return '<article><h2>'+esc(label)+' · '+count.n+'</h2>'+(results.length?results.map(t=>'<div class="track"><div><b>'+link(kind,t.id,t.title)+'</b><small style="display:block">'+esc(t.owner||'بدون مسئول')+' · '+dt(t.due_on)+' · فوریت '+t.urgency+'، اهمیت '+t.importance+'، مرحله تجاری '+t.commercial+'، بدون مسئول '+t.unassigned+' · '+esc(def.fields.priority.options[t.priority]||'—')+'</small></div>'+(t.opportunity_id?btn('/admin/deal-room?id='+encodeURIComponent(t.opportunity_id),'مذاکره',true):'')+'</div>').join(''):'<p class="hint">کاری ثبت نشده است.</p>')+(count.n>30?'<p class="hint">۳۰ مورد نخست نمایش داده شده است؛ برای مشاهده بقیه به جدول بروید.</p>':'')+'</article>';
  }));
  return '<div class="titlebar"><div><h1>برنامه پیگیری تجاری</h1><p>کارها بر اساس سررسید میلادی و زمان تهران</p></div>'+btn(url(kind)+'?'+new URLSearchParams({stage,q}).toString(),'نمای جدول',true)+btn(url(kind,'new'),'+ کار جدید')+'</div><article><form class="actions crm-filter" method="get" action="'+url(kind)+'"><input type="hidden" name="view" value="agenda"><input name="q" maxlength="120" placeholder="جست‌وجوی عنوان" value="'+esc(q)+'"><select name="stage" aria-label="فیلتر وضعیت">'+options({all:'کارهای باز',...def.fields.stage.options},stage)+'</select><button class="secondary">فیلتر</button></form></article><div class="tracks">'+blocks.join('')+'</div>';
 }
 const cond=[],args=[];
 if(stage!=='all'){cond.push('stage=?');args.push(stage);}
 if(q){cond.push('instr(lower(title), lower(?))>0');args.push(q);}
 const {results}=await db.prepare('SELECT * FROM '+table(kind)+(cond.length?' WHERE '+cond.join(' AND '):'')+' ORDER BY updated_at DESC,id DESC LIMIT 31 OFFSET ?').bind(...args,(pn-1)*30).all();
 if(kind==='opportunities'&&params.get('view')==='board'){
  const groups=await Promise.all(Object.entries(def.fields.stage.options).filter(([k])=>stage==='all'||stage===k).map(async ([k,label])=>{
   const where=q?' AND instr(lower(title),lower(?))>0':'', args=q?[k,q]:[k];
   const count=await db.prepare('SELECT count(*) AS n FROM crm_opportunities WHERE stage=?'+where).bind(...args).first();
   const rows=await db.prepare('SELECT id,title,updated_at FROM crm_opportunities WHERE stage=?'+where+' ORDER BY updated_at DESC,id DESC LIMIT 30').bind(...args).all();
   return '<section style="min-width:240px;flex:1"><article><h2>'+esc(label)+' · '+count.n+'</h2>'+ (rows.results.length?rows.results.map(x=>'<div class="track"><div><b>'+link(kind,x.id,x.title)+'</b><small style="display:block">'+dt(x.updated_at)+'</small></div>'+btn('/admin/deal-room?id='+encodeURIComponent(x.id),'مذاکره',true)+'</div>').join(''):'<p class="hint">فرصتی ثبت نشده است.</p>')+(count.n>30?btn(url(kind)+'?'+new URLSearchParams({stage:k,q}).toString(),'مشاهده همه',true):'')+'</article></section>';
  }));
  return '<div class="titlebar"><div><h1>تابلوی فرصت‌های تجاری</h1><p>نمای مرحله‌ای مذاکرات و فرصت‌ها</p></div>'+btn(url(kind)+'?'+new URLSearchParams({stage,q}).toString(),'نمای جدول',true)+btn(url(kind,'new'),'+ فرصت جدید')+'</div><article><form class="actions crm-filter" method="get" action="'+url(kind)+'"><input type="hidden" name="view" value="board"><input name="q" maxlength="120" placeholder="جست‌وجوی عنوان" value="'+esc(q)+'"><select name="stage" aria-label="فیلتر مرحله">'+options({all:'همه مراحل',...def.fields.stage.options},stage)+'</select><button class="secondary">فیلتر</button></form></article><div style="display:flex;gap:12px;overflow-x:auto;align-items:flex-start;padding-bottom:12px">'+groups.join('')+'</div>';
 }
 const extra=kind==='tasks'?'سررسید':kind==='contracts'?'شماره قرارداد':kind==='opportunities'?'ارزش پیشنهادی':'بازار';
 const detail=r=>kind==='tasks'?dt(r.due_on):kind==='contracts'?esc(r.reference_no||'—'):kind==='opportunities'?esc(r.amount?r.amount+' '+r.currency:'—'):esc(markets[r.market]||'—');
 const list=results.slice(0,30).map(r=>'<tr><td><b>'+link(kind,r.id,r.title)+'</b></td><td>'+badge(kind,r.stage)+'</td><td>'+detail(r)+'</td><td>'+dt(r.updated_at)+'</td><td>'+btn(url(kind,r.id),'باز کردن',true)+'</td></tr>').join('');
 const pager=p=>url(kind)+'?'+new URLSearchParams({stage,q,page:String(p)}).toString();
 return '<div class="titlebar"><div><h1>'+def.label+'</h1><p>'+def.hint+'</p></div>'+(kind==='opportunities'?btn(url(kind)+'?'+new URLSearchParams({view:'board',stage,q}).toString(),'نمای کانبان',true):'')+(kind==='tasks'?btn(url(kind)+'?'+new URLSearchParams({view:'agenda',stage,q}).toString(),'برنامه پیگیری',true)+btn(url(kind)+'?view=calendar','تقویم',true):'')+btn(url(kind,'new'),'+ '+def.singular+' جدید')+'</div><article><form class="actions crm-filter" method="get" action="'+url(kind)+'"><input name="q" placeholder="جست‌وجوی عنوان" maxlength="120" value="'+esc(q)+'"><select name="stage" aria-label="فیلتر مرحله">'+options({all:'همه مراحل',...def.fields.stage.options},stage)+'</select><button class="secondary">فیلتر</button></form>'+(list?'<div class="table-scroll"><table><thead><tr><th>عنوان</th><th>مرحله</th><th>'+extra+'</th><th>آخرین تغییر</th><th>مدیریت</th></tr></thead><tbody>'+list+'</tbody></table></div>':'<div class="empty">رکوردی با این شرایط وجود ندارد.<p>برای شروع، '+btn(url(kind,'new'),def.singular+' جدید',true)+' را ثبت کنید.</p></div>')+'<div class="actions" style="margin-top:16px">'+(pn>1?btn(pager(pn-1),'صفحه قبل',true):'')+(results.length>30?btn(pager(pn+1),'صفحه بعد',true):'')+'</div></article>';
}
export async function crmDashboard(db){
 const count={};for(const k of Object.keys(crm)){const r=await db.prepare('SELECT stage,count(*) AS n FROM '+table(k)+' GROUP BY stage').all();count[k]=Object.fromEntries(r.results.map(x=>[x.stage,x.n]));}
 const total=k=>Object.values(count[k]).reduce((a,b)=>a+b,0);
 const d=today(),due=await db.prepare("SELECT COUNT(*) AS n FROM crm_tasks WHERE stage IN ('todo','doing') AND due_on<>'' AND due_on<?").bind(d).first();
 const tasks=await db.prepare("SELECT id,title,due_on,priority FROM crm_tasks WHERE stage IN ('todo','doing') ORDER BY CASE WHEN due_on='' THEN 1 ELSE 0 END,due_on,CASE WHEN priority='high' THEN 0 ELSE 1 END LIMIT 6").all();
 const todayCount=await db.prepare("SELECT count(*) AS n FROM crm_tasks WHERE stage IN ('todo','doing') AND due_on=?").bind(d).first();
 const recent=(await db.prepare("SELECT e.subject,e.kind,e.created_at,e.opportunity_id,o.title FROM deal_events e JOIN crm_opportunities o ON o.id=e.opportunity_id ORDER BY e.created_at DESC,e.id DESC LIMIT 6").all()).results;
 const quick=[['مذاکرات فعال',count.opportunities.negotiation||0,'/admin/opportunities?view=board&stage=negotiation'],['اقدامات امروز',todayCount.n,'/admin/tasks?view=agenda'],['سررسید گذشته',due.n,'/admin/tasks?view=agenda'],['قراردادهای در اجرا',count.contracts.in_execution||0,'/admin/contracts?stage=in_execution']].map(([label,n,href])=>'<a class="stat crm-stat" href="'+esc(href)+'"><small>'+esc(label)+'</small><strong>'+n+'</strong></a>').join('');
 const checks=[
 ['اقدامات عقب‌افتاده',"SELECT id,title FROM crm_tasks WHERE stage IN ('todo','doing') AND due_on<>'' AND due_on<?",[d],'tasks','تاریخ پیگیری را بررسی کنید.'],
 ['اقدامات بدون مسئول',"SELECT id,title FROM crm_tasks WHERE stage IN ('todo','doing') AND trim(coalesce(owner,''))='' ",[],'tasks','مسئول پیگیری تعیین کنید.'],
 ['فرصت‌های بدون اقدام بعدی',"SELECT o.id,o.title FROM crm_opportunities o WHERE o.stage IN ('qualified','proposal','negotiation') AND NOT EXISTS (SELECT 1 FROM crm_tasks t WHERE t.opportunity_id=o.id AND t.stage IN ('todo','doing'))",[],'opportunities','یک اقدام بعدی ثبت کنید.'],
 ['فرصت‌های بدون فعالیت اخیر',"SELECT o.id,o.title FROM crm_opportunities o WHERE o.stage IN ('qualified','proposal','negotiation') AND o.updated_at<datetime('now','-14 days') AND NOT EXISTS (SELECT 1 FROM deal_events e WHERE e.opportunity_id=o.id AND e.created_at>=datetime('now','-14 days'))",[],'opportunities','وضعیت پرونده را بازبینی کنید.']
 ];
 const alerts=await Promise.all(checks.map(async ([label,sql,args,kind,hint])=>{
  const n=await db.prepare('SELECT count(*) AS n FROM ('+sql+')').bind(...args).first();
  const rows=await db.prepare(sql+' ORDER BY id LIMIT 5').bind(...args).all();
  return '<article><div class="panel-head"><h3>'+esc(label)+'</h3><span class="pill '+(n.n?'pending':'pub')+'">'+n.n+'</span></div><p class="hint">'+esc(hint)+'</p>'+rows.results.map(x=>'<a class="track" href="'+url(kind,x.id)+'">'+esc(x.title)+'</a>').join('')+(n.n>5?btn(url(kind),'فهرست کامل رکوردها',true):'')+'</article>';
 }));
 const daily=(await db.prepare("WITH ranked AS (SELECT t.id,t.title,t.owner,t.due_on,t.priority,o.stage AS deal_stage, CASE WHEN t.due_on<>'' AND t.due_on<? THEN 35+min(20,max(0,CAST(julianday(?)-julianday(t.due_on) AS INTEGER))) WHEN t.due_on=? THEN 30 WHEN t.due_on<>'' AND t.due_on<=date(?,'+3 days') THEN 15 ELSE 0 END AS urgency, CASE WHEN t.priority='high' THEN 25 ELSE 0 END AS importance, CASE o.stage WHEN 'negotiation' THEN 15 WHEN 'proposal' THEN 10 WHEN 'qualified' THEN 5 ELSE 0 END AS commercial, CASE WHEN trim(coalesce(t.owner,''))='' THEN 5 ELSE 0 END AS unassigned FROM crm_tasks t LEFT JOIN crm_opportunities o ON o.id=t.opportunity_id WHERE t.stage IN ('todo','doing')) SELECT *,urgency+importance+commercial+unassigned AS score FROM ranked WHERE urgency+importance+commercial+unassigned>0 ORDER BY score DESC,urgency DESC,id LIMIT 10").bind(d,d,d,d).all()).results;
 const dailyPanel='<article><div class="panel-head"><h2>گزارش روزانه مدیریت</h2><small>'+esc(new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone:'Asia/Tehran',dateStyle:'full'}).format(new Date()))+'</small></div><p>اقدامات امروز: '+todayCount.n+' · عقب‌افتاده: '+due.n+' · مذاکرات فعال: '+(count.opportunities.negotiation||0)+'</p><h3>اولویت‌های پیشنهادی امروز</h3>'+(daily.length?daily.map((t,i)=>'<a class="track" href="'+url('tasks',t.id)+'"><div><b>'+(i+1)+'. '+esc(t.title)+'</b><small style="display:block">'+esc(t.owner||'بدون مسئول')+' · '+dt(t.due_on)+' · فوریت '+t.urgency+'، اهمیت '+t.importance+'، مرحله '+t.commercial+'، بدون مسئول '+t.unassigned+'</small></div><span class="pill pending">'+esc(String(t.score))+' / 100'+'</span></a>').join(''):'<p class="hint">اقدام فوری بر اساس قواعد فعلی یافت نشد.</p>')+'<p class="hint">حداکثر ۱۰ پیشنهاد بر اساس امتیاز از ۱۰۰: فوریت ۵۵، اهمیت ۲۵، مرحله تجاری ۱۵ و نبود مسئول ۵. گزارش هنگام باز کردن صفحه به‌روز می‌شود.</p>'+btn('/admin/tasks?view=agenda','مشاهده برنامه پیگیری',true)+'</article>';
 const reminders=(await db.prepare("SELECT id,title,owner,due_on FROM crm_tasks WHERE stage IN ('todo','doing') AND due_on>? AND due_on<=date(?,'+3 days') ORDER BY due_on,CASE WHEN priority='high' THEN 0 ELSE 1 END,id LIMIT 11").bind(d,d).all()).results;
 const upcomingCount=await db.prepare("SELECT count(*) AS n FROM crm_tasks WHERE stage IN ('todo','doing') AND due_on>? AND due_on<=date(?,'+3 days')").bind(d,d).first();
 const notificationPanel='<article id="manager-notifications"><div class="panel-head"><h2>مرکز اعلان‌ها و یادآوری‌ها</h2><span class="pill '+(due.n+todayCount.n+upcomingCount.n?'pending':'pub')+'">'+(due.n+todayCount.n+upcomingCount.n)+' اقدام نیازمند توجه</span></div><div class="grid crm-grid"><a class="stat" href="/admin/tasks?view=agenda"><small>عقب‌افتاده</small><strong>'+due.n+'</strong></a><a class="stat" href="/admin/tasks?view=agenda"><small>امروز</small><strong>'+todayCount.n+'</strong></a><a class="stat" href="/admin/tasks?view=agenda"><small>سه روز آینده</small><strong>'+upcomingCount.n+'</strong></a></div><h3>یادآوری سررسیدهای نزدیک</h3>'+(reminders.length?reminders.slice(0,10).map(t=>'<a class="track" href="'+url('tasks',t.id)+'"><b>'+esc(t.title)+'</b><small>'+esc(t.owner||'بدون مسئول')+' · '+dt(t.due_on)+'</small></a>').join(''):'<p class="hint">در سه روز آینده سررسیدی ثبت نشده است.</p>')+(reminders.length>10?btn('/admin/tasks?view=agenda','مشاهده همه اقدامات',true):'')+'<p class="hint">اعلان‌های داخلی هنگام بارگذاری داشبورد محاسبه می‌شوند؛ ارسال بیرونی یا زمان‌بندی پس‌زمینه فعال نیست.</p></article>';
 const healthSql="WITH flags AS (SELECT o.id,o.title, CASE WHEN NOT EXISTS (SELECT 1 FROM crm_tasks t WHERE t.opportunity_id=o.id AND t.stage IN ('todo','doing')) THEN 30 ELSE 0 END AS no_next, CASE WHEN EXISTS (SELECT 1 FROM crm_tasks t WHERE t.opportunity_id=o.id AND t.stage IN ('todo','doing') AND t.due_on<>'' AND t.due_on<?) THEN 25 ELSE 0 END AS overdue, CASE WHEN o.updated_at<datetime('now','-14 days') AND NOT EXISTS (SELECT 1 FROM deal_events e WHERE e.opportunity_id=o.id AND e.created_at>=datetime('now','-14 days')) THEN 30 ELSE 0 END AS stale, CASE WHEN EXISTS (SELECT 1 FROM crm_tasks t WHERE t.opportunity_id=o.id AND t.stage IN ('todo','doing') AND trim(coalesce(t.owner,''))='') THEN 15 ELSE 0 END AS unassigned FROM crm_opportunities o WHERE o.stage IN ('qualified','proposal','negotiation')), scored AS (SELECT *,100-no_next-overdue-stale-unassigned AS health FROM flags) ";
 const healthRows=(await db.prepare(healthSql+"SELECT * FROM scored ORDER BY health,id LIMIT 10").bind(d).all()).results;
 const healthCounts=await db.prepare(healthSql+"SELECT count(*) AS n,coalesce(sum(CASE WHEN health>=80 THEN 1 ELSE 0 END),0) AS healthy,coalesce(sum(CASE WHEN health>=50 AND health<80 THEN 1 ELSE 0 END),0) AS attention,coalesce(sum(CASE WHEN health>=25 AND health<50 THEN 1 ELSE 0 END),0) AS risk,coalesce(sum(CASE WHEN health<25 THEN 1 ELSE 0 END),0) AS critical FROM scored").bind(d).first();
 const healthPanel='<article><h2>سلامت عملیاتی فرصت‌های تجاری</h2><p class="hint">فقط فرصت‌های در حال ارزیابی، پیشنهاد یا مذاکره؛ شاخص فرایندی است، نه احتمال فروش.</p><div class="grid crm-grid">'+[['سالم',healthCounts.healthy],['نیازمند توجه',healthCounts.attention],['در معرض خطر',healthCounts.risk],['بحرانی',healthCounts.critical]].map(([label,n])=>'<div class="stat"><small>'+esc(label)+'</small><strong>'+n+'</strong></div>').join('')+'</div><h3>پرونده‌های نیازمند بررسی (حداکثر ۱۰)</h3>'+(healthRows.some(x=>x.health<80)?healthRows.filter(x=>x.health<80).map(x=>'<a class="track" href="/admin/deal-room?id='+encodeURIComponent(x.id)+'"><div><b>'+esc(x.title)+'</b><small style="display:block">'+esc([x.no_next?'بدون اقدام بعدی':'',x.overdue?'سررسید گذشته':'',x.stale?'راکد بیش از ۱۴ روز':'',x.unassigned?'اقدام بدون مسئول':''].filter(Boolean).join(' · '))+'</small></div><span class="pill pending">'+x.health+' / 100</span></a>').join(''):'<p>پرونده نیازمند بررسی بر اساس این قواعد یافت نشد.</p>')+'<p class="hint">کسر امتیاز: نبود اقدام بعدی ۳۰، رکود ۳۰، تأخیر ۲۵، نبود مسئول ۱۵.</p></article>';
 const matchPending="FROM inquiries i WHERE i.status IN ('new','review','qualified','negotiation') AND NOT EXISTS (SELECT 1 FROM commercial_matches m WHERE m.inquiry_id=i.id)";
 const matchCount=await db.prepare("SELECT count(*) AS n "+matchPending).first();
 const matchRows=(await db.prepare("SELECT i.id,i.name,i.organization,i.market "+matchPending+" ORDER BY i.created_at ASC,i.id LIMIT 10").all()).results;
 const matchPanel='<article><div class="panel-head"><h2>تطبیق تجاری مشتریان و آثار</h2><span class="pill '+(matchCount.n?'pending':'pub')+'">'+matchCount.n+' درخواست باز بدون تطبیق تأییدشده</span></div><p class="hint">درخواست‌ها به ترتیب قدمت نمایش داده می‌شوند؛ برای بررسی پیشنهادهای آثار و اعضا وارد پرونده شوید.</p>'+(matchRows.length?matchRows.map(x=>'<a class="track" href="/admin/matching?id='+encodeURIComponent(x.id)+'"><b>'+esc(x.organization||x.name)+'</b><small>'+esc(markets[x.market]||x.market)+'</small></a>').join(''):'<p>درخواست باز بدون تطبیق تأییدشده یافت نشد.</p>')+btn('/admin/matching','مرکز تطبیق تجاری',true)+'</article>';
 const partnerRows=(await db.prepare("WITH opp AS (SELECT partner_id,count(*) AS total,sum(CASE WHEN stage='won' THEN 1 ELSE 0 END) AS won,sum(CASE WHEN stage='lost' THEN 1 ELSE 0 END) AS lost,sum(CASE WHEN stage IN ('identified','qualified','proposal','negotiation') THEN 1 ELSE 0 END) AS active FROM crm_opportunities GROUP BY partner_id), contracts AS (SELECT o.partner_id,count(*) AS signed FROM crm_contracts c JOIN crm_opportunities o ON o.id=c.opportunity_id WHERE c.stage IN ('signed','in_execution','completed') GROUP BY o.partner_id), tasks AS (SELECT o.partner_id,sum(CASE WHEN t.stage='done' THEN 1 ELSE 0 END) AS done,sum(CASE WHEN t.stage IN ('todo','doing') AND t.due_on<>'' AND t.due_on<? THEN 1 ELSE 0 END) AS late FROM crm_tasks t JOIN crm_opportunities o ON o.id=t.opportunity_id GROUP BY o.partner_id) SELECT p.id,p.title,p.market,CASE WHEN m.partner_id IS NULL THEN 0 ELSE 1 END AS member,coalesce(o.total,0) AS total,coalesce(o.won,0) AS won,coalesce(o.lost,0) AS lost,coalesce(o.active,0) AS active,coalesce(c.signed,0) AS signed,coalesce(t.done,0) AS done,coalesce(t.late,0) AS late FROM crm_partners p LEFT JOIN member_profiles m ON m.partner_id=p.id LEFT JOIN opp o ON o.partner_id=p.id LEFT JOIN contracts c ON c.partner_id=p.id LEFT JOIN tasks t ON t.partner_id=p.id WHERE p.stage='active' ORDER BY coalesce(o.total,0) DESC,p.id LIMIT 21").bind(d).all()).results;
 const partnerPanel='<article><div class="panel-head"><h2>کارنامه عملیاتی اعضا و شرکا</h2>'+btn('/admin/partners','مدیریت شرکا',true)+'</div><p class="hint">شاخص‌های تجمعی پرونده‌های مرتبط با شریک؛ بدون رتبه‌بندی کیفیت یا انتساب عملکرد فردی.</p>'+(partnerRows.length?'<div class="table-scroll"><table><thead><tr><th>عضو / شریک</th><th>بازار</th><th>فرصت باز</th><th>موفق</th><th>ناموفق</th><th>قرارداد امضاشده یا بعدتر</th><th>اقدام انجام‌شده</th><th>عقب‌افتاده</th></tr></thead><tbody>'+partnerRows.slice(0,20).map(p=>'<tr><td>'+link('partners',p.id,p.title)+'<small> · '+(p.member?'دارای پروفایل عضویت':'شریک')+'</small></td><td>'+esc(markets[p.market]||p.market)+'</td>'+[p.active,p.won,p.lost,p.signed,p.done,p.late].map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p>شریک فعال ثبت نشده است.</p>')+(partnerRows.length>20?'<p class="hint">۲۰ شریک با بیشترین تعداد فرصت ثبت‌شده نمایش داده شده‌اند.</p>':'')+'</article>';
 const manager='<section><h2>DibaMedia Manager · دستیار مدیریت</h2><p class="hint">پایش خودکار بر اساس قواعد؛ بدون تغییر اطلاعات. معیار عدم فعالیت: ۱۴ روز. هر پرونده ممکن است در چند گروه ظاهر شود.</p><div class="tracks">'+alerts.join('')+'</div></section>';
 const shortcuts='<article><div class="actions">'+btn('/admin/opportunities?view=board','کانبان تجاری')+btn('/admin/tasks?view=agenda','مرکز پیگیری',true)+btn('/admin/tasks?view=calendar','تقویم تجاری',true)+'</div></article>';
 const recentPanel='<article><h2>آخرین فعالیت‌های مذاکرات</h2>'+(recent.length?recent.map(e=>'<a class="track" href="/admin/deal-room?id='+encodeURIComponent(e.opportunity_id)+'"><div><b>'+esc(e.subject)+'</b><small style="display:block">'+esc(e.title)+'</small></div><small>'+dt(e.created_at)+'</small></a>').join(''):'<p class="hint">هنوز فعالیتی ثبت نشده است.</p>')+'</article>';
 const cards=Object.keys(crm).map(k=>'<a class="stat crm-stat" href="'+url(k)+'"><small>'+crm[k].label+'</small><strong>'+total(k)+'</strong><span>مشاهده و مدیریت ←</span></a>').join('');
 const bars=Object.entries(crm.opportunities.fields.stage.options).map(([k,label])=>{const n=count.opportunities[k]||0;return '<div class="chart-line"><div><span>'+esc(label)+'</span><b>'+n+'</b></div><div class="chart-track"><span style="background:#298979;width:'+(total('opportunities')?n/total('opportunities')*100:0)+'%"></span></div></div>';}).join('');
 return '<div class="titlebar"><div><h1>داشبورد عملیات تجاری‌سازی</h1><p>از درخواست همکاری تا پروژه، فرصت، قرارداد و اقدام بعدی</p></div>'+btn(url('projects','new'),'+ پروژه جدید')+'</div><div class="grid crm-grid">'+quick+'</div>'+shortcuts+notificationPanel+dailyPanel+'<div class="grid crm-grid">'+cards+'</div><div class="tracks" style="margin-top:20px"><article><div class="panel-head"><h2>قیف فرصت‌های تجاری</h2>'+btn(url('opportunities'),'مشاهده',true)+'</div>'+bars+'<p class="hint">تعداد فرصت‌ها در مراحل مختلف؛ نه درآمد یا فروش قطعی.</p></article><article><div class="panel-head"><h2>اقدام‌های پیش رو</h2><span class="pill '+(due.n?'pending':'pub')+'">'+due.n+' سررسید گذشته</span></div>'+(tasks.results.length?tasks.results.map(t=>'<a class="track" href="'+url('tasks',t.id)+'"><b>'+esc(t.title)+'</b><small dir="ltr">'+dt(t.due_on)+'</small></a>').join(''):'<div class="empty">هنوز کار بازی ثبت نشده است.</div>')+btn(url('tasks','new'),'+ ثبت کار بعدی',true)+'</article></div>'+healthPanel+matchPanel+partnerPanel+manager+recentPanel;
}
