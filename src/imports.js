import {esc} from './media.js';
import {recordId,markets} from './operations.js';
import {crm} from './crm.js';
import {validOrigin} from './auth.js';
const maxBytes=200000,maxRows=50;
const f=(label,max,required=false,values=null)=>({label,max,required,values});
const company={slug:f('شناسه انگلیسی نشانی',100,true),title:f('نام داخلی شرکت',180,true),kind:f('نوع شریک',30,true,Object.keys(crm.partners.fields.kind.options)),market:f('بازار',30,true,Object.keys(markets)),country:f('کشور / شهر (داخلی)',160),contact_name:f('فرد رابط (داخلی)',160),email:f('ایمیل (داخلی)',254),phone:f('تلفن (داخلی)',40),notes:f('یادداشت خصوصی',6000),category:f('حوزه فعالیت',30,true,['animation','film','game','publishing','manufacturing','distribution','services','other']),name_fa:f('نام عمومی فارسی',180,true),name_en:f('نام عمومی انگلیسی',180),description_fa:f('معرفی فارسی',4000),description_en:f('معرفی انگلیسی',4000),specialty_fa:f('تخصص فارسی',500),specialty_en:f('تخصص انگلیسی',500),capacity_fa:f('ظرفیت همکاری فارسی',1000),capacity_en:f('ظرفیت همکاری انگلیسی',1000),location_fa:f('موقعیت عمومی فارسی',180),location_en:f('موقعیت عمومی انگلیسی',180),website:f('وب‌سایت HTTPS',1000)};
const work={slug:f('شناسه انگلیسی نشانی',100,true),title_fa:f('عنوان فارسی',180),title_en:f('عنوان انگلیسی',180),description_fa:f('معرفی فارسی',4000),description_en:f('معرفی انگلیسی',4000),category:f('نوع اثر',30,true,['animation','film','game','character','publishing','merchandise','other']),genre:f('ژانر',100),audience:f('مخاطب',30,false,['preschool','children','teens','family','adult','all']),readiness:f('آمادگی عرضه',30,false,['concept','development','production','complete']),rights_fa:f('حقوق قابل عرضه فارسی',1500),rights_en:f('حقوق قابل عرضه انگلیسی',1500),markets:f('بازار',30,false,['domestic','international','both']),cooperation:f('مدل همکاری',30,false,['sales','licensing','coproduction','investment','product','other']),partner_slug:f('شناسه شرکت ثبت‌شده (اختیاری)',100),owner_fa:f('صاحب حقوق فارسی',180),owner_en:f('صاحب حقوق انگلیسی',180),format_fa:f('قالب فارسی',180),format_en:f('قالب انگلیسی',180),languages_fa:f('زبان‌های موجود فارسی',180),languages_en:f('زبان‌های موجود انگلیسی',180),trailer_url:f('لینک عمومی تیزر HTTPS',1000),deck_url:f('لینک پرونده عمومی HTTPS',1000),internal_notes:f('یادداشت خصوصی',4000),restricted_dossier:f('پرونده محدود داخلی',4000)};
const schemas={companies:company,works:work},labels={companies:'شرکت‌ها و ظرفیت‌ها',works:'آثار، محصولات و IP'};
const profileKeys=['category','name_fa','name_en','description_fa','description_en','specialty_fa','specialty_en','capacity_fa','capacity_en','location_fa','location_en','website'];
const crmKeys=['title','kind','market','country','contact_name','email','phone','notes'];
const workKeys=Object.keys(work).filter(k=>!['partner_slug','internal_notes','restricted_dossier'].includes(k));
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const slugOK=s=>/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
function schema(kind){if(!Object.hasOwn(schemas,kind))throw new TypeError('Invalid import type');return schemas[kind];}
// Strict RFC-style CSV; no formulas are executed and no external URLs fetched.
export function parseCsv(raw){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>maxBytes)throw new TypeError('حجم فایل بیش از ۲۰۰ کیلوبایت است.');
 const s=raw.replace(/^\uFEFF/,''),rows=[];let row=[],cell='',quoted=false,closed=false;
 const push=()=>{row.push(cell);cell='';closed=false;if(row.length>35)throw new TypeError('تعداد ستون‌ها بیش از حد مجاز است.');};
 const pushRow=()=>{push();if(row.some(v=>v.trim()))rows.push(row);row=[];if(rows.length>maxRows+1)throw new TypeError('حداکثر ۵۰ ردیف در هر فایل.');};
 for(let i=0;i<s.length;i++){const ch=s[i];
  if(ch==='\0')throw new TypeError('فایل متنی UTF-8 معتبر نیست.');
  if(quoted){if(ch==='"'){if(s[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=ch;continue;}
  if(ch===','){push();continue;}if(ch==='\n'||ch==='\r'){if(ch==='\r'&&s[i+1]==='\n')i++;pushRow();continue;}
  if(closed)throw new TypeError('ساختار نقل‌قول CSV نامعتبر است.');
  if(ch==='"'){if(cell)throw new TypeError('ساختار نقل‌قول CSV نامعتبر است.');quoted=true;}else cell+=ch;
 }
 if(quoted)throw new TypeError('نقل‌قول بسته نشده در CSV.');if(row.length||cell||closed)pushRow();
 return rows;
}
export async function uploadImport(request,env,actor,validCsrf){
 if(!validOrigin(request)||!/^multipart\/form-data;/i.test(request.headers.get('Content-Type')||''))throw new TypeError('Invalid upload');
 const reader=request.body?.getReader();if(!reader)throw new TypeError('Missing upload');
 let size=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes+16000){await reader.cancel();throw new TypeError('فایل بیش از حد مجاز است.');}chunks.push(value);}}finally{reader.releaseLock();}
 const data=await new Response(new Blob(chunks),{headers:{'Content-Type':request.headers.get('Content-Type')}}).formData();
 for(const k of data.keys())if(data.getAll(k).length!==1)throw new TypeError('Duplicate field');
 if(!await validCsrf(request,env,actor,data.get('csrf')))return {forbidden:true};
 const file=data.get('file');if(!(file instanceof File)||file.size>maxBytes||!file.name.toLowerCase().endsWith('.csv'))throw new TypeError('فقط فایل CSV UTF-8 پذیرفته می‌شود.');
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
 return previewImport(env.CMS_DB,data.get('kind'),raw,actor);
}
const norm=s=>String(s||'').trim().replaceAll('ي','ی').replaceAll('ك','ک').replace(/[A-Z]/g,x=>x.toLowerCase());
const sqlNorm=s=>"lower(trim(replace(replace("+s+",'ي','ی'),'ك','ک')))";
const j=k=>"json_extract(r.value,'$."+k+"')";
const companyConflict="EXISTS(SELECT 1 FROM crm_partners c WHERE "+sqlNorm('c.title')+"="+sqlNorm(j('title'))+") OR EXISTS(SELECT 1 FROM member_profiles m WHERE m.slug="+j('slug')+")";
const workConflict="EXISTS(SELECT 1 FROM ip_catalog i WHERE i.slug="+j('slug')+" OR ("+j('title_fa')+"<>'' AND "+sqlNorm('i.title_fa')+"="+sqlNorm(j('title_fa'))+") OR ("+j('title_en')+"<>'' AND "+sqlNorm('i.title_en')+"="+sqlNorm(j('title_en'))+")) OR ("+j('partner_slug')+"<>'' AND NOT EXISTS(SELECT 1 FROM member_profiles m WHERE m.slug="+j('partner_slug')+"))";
const conflict=k=>k==='companies'?companyConflict:workConflict;
async function checkConflicts(db,kind,rows){
 const {results}=await db.prepare('SELECT r.key AS idx FROM json_each(?) r WHERE '+conflict(kind)).bind(JSON.stringify(rows)).all();
 return results.map(x=>Number(x.idx));
}
export async function previewImport(db,kind,raw,actor){
 const spec=schema(kind),[header,...data]=parseCsv(raw);if(!header||!data.length)throw new TypeError('فایل فاقد ردیف اطلاعات است.');
 const cols=header.map(x=>x.trim());
 if(new Set(cols).size!==cols.length||cols.some(k=>!Object.hasOwn(spec,k))||Object.entries(spec).some(([k,v])=>v.required&&!cols.includes(k)))throw new TypeError('ستون‌ها نامعتبر یا ناقص‌اند؛ قالب همین بخش را دانلود کنید.');
 const errors=[],rows=[],seen=new Map();
 for(let i=0;i<data.length;i++){
  const input=data[i],n=i+2,v={id:crypto.randomUUID()};
  if(input.length!==cols.length){errors.push({n,message:'تعداد ستون‌ها با عنوان‌ها برابر نیست.'});continue;}
  for(const [k,s] of Object.entries(spec)){
   let val=(input[cols.indexOf(k)]||'').trim();
   if(val.length>s.max||s.required&&!val||s.values&&val&&!s.values.includes(val))errors.push({n,message:'فیلد نامعتبر: '+k});
   if(['website','trailer_url','deck_url'].includes(k)&&val){try{const u=new URL(val);if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||u.href.length>s.max)throw new Error();val=u.href;}catch{errors.push({n,message:'نشانی HTTPS نامعتبر: '+k});}}
   v[k]=val;
  }
  if(!slugOK(v.slug)||v.partner_slug&&!slugOK(v.partner_slug))errors.push({n,message:'شناسه نشانی نامعتبر است.'});
  if(kind==='companies'&&v.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))errors.push({n,message:'ایمیل نامعتبر است.'});
  if(kind==='works'&&!v.title_fa&&!v.title_en)errors.push({n,message:'حداقل یکی از عنوان‌های فارسی یا انگلیسی لازم است.'});
  for(const k of kind==='companies'?['slug','title']:['slug','title_fa','title_en']){
   if(!v[k])continue;const key=k+':'+norm(v[k]);if(seen.has(key))errors.push({n,message:'تکراری در فایل؛ '+k+' در ردیف '+seen.get(key)+' نیز آمده است.'});else seen.set(key,n);
  }
  if(kind==='companies')v.profile=Object.fromEntries([...profileKeys.map(k=>[k,v[k]]),['logo',''],['cover','']]);
  rows.push(v);
 }
 if(errors.length)return {kind,errors};
 for(const idx of await checkConflicts(db,kind,rows))errors.push({n:idx+2,message:kind==='companies'?'نام شرکت یا شناسه پیش‌تر ثبت شده است.':'عنوان یا شناسه اثر تکراری است یا شناسه شرکت یافت نشد.'});
 if(errors.length)return {kind,errors};
 const id=crypto.randomUUID();await db.prepare("INSERT INTO import_batches(id,kind,state,payload,row_count,actor) VALUES (?,?,'review',?,?,?)").bind(id,kind,JSON.stringify(rows),rows.length,actor.email).run();
 return {id,kind,errors:[]};
}
const rowSource=" FROM import_batches b,json_each(b.payload) r WHERE b.id=? AND b.state='applying'";
const values=keys=>keys.map(j).join(',');
export async function commitImport(db,id,actor,confirmed){
 if(!recordId(id)||confirmed!=='yes')throw new TypeError('Invalid approval');
 const b=await db.prepare("SELECT kind,state FROM import_batches WHERE id=? AND actor=?").bind(id,actor.email).first();
 if(!b||b.state!=='review')return false;
 const kind=b.kind;
 const guard=db.prepare("UPDATE import_batches SET state='applying' WHERE id=? AND actor=? AND state='review' AND NOT EXISTS(SELECT 1 FROM json_each(import_batches.payload) r WHERE "+conflict(kind)+")").bind(id,actor.email);
 const statements=kind==='companies'?[
  db.prepare("INSERT INTO crm_partners(id,"+crmKeys.join(',')+",stage) SELECT "+j('id')+","+values(crmKeys)+",'prospect'"+rowSource).bind(id),
  db.prepare("INSERT INTO member_profiles(partner_id,slug,membership_status,draft,revision) SELECT "+j('id')+","+j('slug')+",'candidate',"+j('profile')+",1"+rowSource).bind(id),
  db.prepare("INSERT INTO crm_events(kind,record_id,stage,action,actor) SELECT 'partners',"+j('id')+",'prospect','create',?"+rowSource).bind(actor.email,id)
 ]:[
  db.prepare("INSERT INTO ip_catalog(id,"+workKeys.join(',')+",partner_id,status) SELECT "+j('id')+","+values(workKeys)+",(SELECT partner_id FROM member_profiles WHERE slug="+j('partner_slug')+"),'draft'"+rowSource).bind(id),
  db.prepare("INSERT INTO ip_catalog_private(ip_id,internal_notes,restricted_dossier) SELECT "+values(['id','internal_notes','restricted_dossier'])+rowSource).bind(id),
  db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'ip_create',"+j('id')+rowSource).bind(actor.email,id)
 ];
 const result=await db.batch([guard,...statements,db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'bulk_import',id FROM import_batches WHERE id=? AND state='applying'").bind(actor.email,id),db.prepare("UPDATE import_batches SET state='applied',applied_at=CURRENT_TIMESTAMP,payload=(SELECT json_group_array(json_object('id',json_extract(value,'$.id'),'title',COALESCE(json_extract(value,'$.title'),NULLIF(json_extract(value,'$.title_fa'),''),json_extract(value,'$.title_en')))) FROM json_each(import_batches.payload)) WHERE id=? AND state='applying'").bind(id)]);
 return result[0].meta.changes===1;
}
export async function discardImport(db,id,actor){
 if(!recordId(id))throw new TypeError('Invalid batch');
 const result=await db.prepare("UPDATE import_batches SET state='discarded',payload='[]' WHERE id=? AND actor=? AND state='review'").bind(id,actor.email).run();return result.meta.changes===1;
}
export function template(kind){
 const spec=schema(kind);
 return new Response('\uFEFF'+Object.keys(spec).join(',')+'\r\n',{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="dibamedia-'+kind+'.csv"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
export async function importsView(db,actor,params,errors=[]){
 const id=params.get('id');
 const header='<div class="titlebar"><div><h1>مرکز ورود انبوه اطلاعات</h1><p>ورود مرحله‌ای شرکت‌ها و آثار، بدون انتشار یا بازنویسی داده‌های قبلی</p></div><a class="btn secondary" href="/admin/imports">ورود جدید</a></div>';
 if(id){
  if(!recordId(id))throw new TypeError('Invalid batch');
  const b=await db.prepare('SELECT * FROM import_batches WHERE id=? AND actor=?').bind(id,actor.email).first();if(!b)throw new TypeError('Unknown batch');
  const spec=schema(b.kind),rows=JSON.parse(b.payload),route=b.kind==='companies'?'members':'catalog';
  const common=hidden('csrf',actor.csrf)+hidden('id',id);
  return header+'<article><h2>'+labels[b.kind]+' — '+b.row_count+' ردیف</h2><p>'+({review:'در انتظار بررسی',applied:'با موفقیت ثبت شد؛ همه اطلاعات غیرعمومی هستند.',discarded:'انصراف از ورود اطلاعات',applying:'در حال ثبت'}[b.state])+'</p>'+(b.state==='review'?'<p>تمام فیلدهای زیر را بررسی کنید. ثبت فقط به‌صورت عضو بالقوه یا پیش‌نویس انجام می‌شود. اگر حتی یک رکورد تکراری شده باشد کل ورود متوقف خواهد شد.</p><form method="post" action="/admin/imports/commit">'+common+'<label><input type="checkbox" name="confirm" value="yes" required> صحت اطلاعات و ثبت غیرعمومی این '+b.row_count+' ردیف را تأیید می‌کنم.</label><p><button>ثبت همه ردیف‌ها</button></p></form><form method="post" action="/admin/imports/discard">'+common+'<button class="secondary">انصراف و حذف پیش‌نمایش</button></form>':'')+'</article>'+rows.map((r,i)=>'<article><div class="panel-head"><h2>'+esc(r.title||r.title_fa||r.title_en)+'</h2><small>ردیف '+(i+2)+'</small></div>'+ (b.state==='applied'?'<p><a class="btn secondary" href="/admin/'+route+'?id='+esc(r.id)+'">باز کردن پرونده ثبت‌شده</a></p>':'<div class="crm-fields">'+Object.entries(spec).filter(([k])=>r[k]).map(([k,v])=>'<div><small>'+esc(v.label)+'</small><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(r[k])+'</p></div>').join('')+'</div>')+'</article>').join('');
 }
 const {results}=await db.prepare('SELECT id,kind,state,row_count,created_at FROM import_batches WHERE actor=? ORDER BY created_at DESC,id DESC LIMIT 30').bind(actor.email).all();
 return header+(errors.length?'<article><h2>خطاهای فایل؛ هیچ داده‌ای وارد نشده است</h2>'+errors.map(e=>'<p>ردیف '+e.n+' — '+esc(e.message)+'</p>').join('')+'</article>':'')+Object.entries(schemas).map(([kind,spec])=>'<article><h2>'+labels[kind]+'</h2><p><a class="btn secondary" href="/admin/imports/template?kind='+kind+'">دانلود قالب CSV قابل‌ویرایش در Excel</a></p><p>قالب را در Excel باز کنید، عنوان ستون‌ها را تغییر ندهید و به صورت CSV UTF-8 با جداکننده ویرگول ذخیره کنید. حداکثر ۵۰ ردیف و ۲۰۰ کیلوبایت.</p><details><summary>راهنمای ستون‌ها و مقادیر مجاز</summary><div class="table-scroll"><table><thead><tr><th>ستون</th><th>شرح</th><th>مقادیر مجاز</th></tr></thead><tbody>'+Object.entries(spec).map(([k,v])=>'<tr><td dir="ltr">'+esc(k)+'</td><td>'+esc(v.label)+(v.required?' (الزامی)':'')+'</td><td dir="ltr">'+esc(v.values?.join(' / ')||'')+'</td></tr>').join('')+'</tbody></table></div></details><form method="post" enctype="multipart/form-data" action="/admin/imports/preview">'+hidden('csrf',actor.csrf)+hidden('kind',kind)+'<label>فایل CSV<input type="file" name="file" accept=".csv,text/csv" required></label><p><button>بررسی فایل و پیش‌نمایش</button></p></form></article>').join('')+'<article><h2>سوابق ورود</h2>'+(results.length?results.map(b=>'<a class="track" href="/admin/imports?id='+esc(b.id)+'"><b>'+labels[b.kind]+' · '+b.row_count+' ردیف</b><span>'+esc({review:'در انتظار بررسی',applied:'ثبت‌شده',discarded:'لغوشده',applying:'در حال ثبت'}[b.state])+' · '+esc(b.created_at)+'</span></a>').join(''):'<p>هنوز فایلی ثبت نشده است.</p>')+'</article>';
}
