import {notArchived} from './staff-operational.js';
// RC3.26: contract administration, bilingual content and bounded media library.
// All data is in the existing isolated staging database.
import {validWorkId} from './staff-work.js';
import {canWriteRecords,canReadRecords} from './staff-records.js';
export const extensionSchema=[
 "CREATE TABLE IF NOT EXISTS staging_record_details (record_id TEXT PRIMARY KEY REFERENCES staging_records(id), payload TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS staging_media_assets (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES admin_staff(id), title TEXT NOT NULL, alt_fa TEXT NOT NULL, alt_en TEXT NOT NULL, mime TEXT NOT NULL, body TEXT NOT NULL, url TEXT NOT NULL DEFAULT '', byte_size INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1, archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
 "CREATE INDEX IF NOT EXISTS staging_media_owner ON staging_media_assets(owner_id,created_at)"
];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const live="EXISTS (SELECT 1 FROM admin_staff_sessions s JOIN admin_staff a ON a.id=s.staff_id WHERE s.token_digest=? AND s.staff_id=? AND s.revoked_at IS NULL AND datetime(s.expires_at)>CURRENT_TIMESTAMP AND a.status='active' AND a.role=?)";
const args=u=>[u.sessionDigest,u.id,u.role];
const text=(v,n,required=false)=>typeof v==='string'&&v.trim().length<=n&&(!required||v.trim())?v.trim():null;
const date=v=>v===''||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
const revision=v=>/^\d+$/.test(v)&&Number.isSafeInteger(+v)&&+v>0;
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const input=(k,label,v='',type='text',max=120)=>'<label>'+label+'<input name="'+k+'" type="'+type+'" value="'+esc(v)+'" maxlength="'+max+'"></label>';
const area=(k,label,v='',max=5000)=>'<label>'+label+'<textarea name="'+k+'" maxlength="'+max+'">'+esc(v)+'</textarea></label>';
const select=(k,label,choices,v)=>'<label>'+label+'<select name="'+k+'">'+choices.map(([key,name])=>'<option value="'+esc(key)+'"'+(key===v?' selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>';
const contractFields=['party','number','start','end','currency','amount','notes','document_url'];
const contentFields=['title_fa','body_fa','title_en','body_en','section','asset'];
export const extensionFields={contracts:contractFields,content:contentFields};
const sections=[['news','خبر'],['event','رویداد'],['page','صفحه سایت'],['report','گزارش']];
const currencies=[['IRR','ریال'],['IRT','تومان'],['USD','دلار'],['EUR','یورو']];
const safeUrl=v=>{if(v==='')return '';try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=1000?u.href:null}catch{return null}};
const parse=s=>{try{return JSON.parse(s)||{}}catch{return {}}};
async function owned(db,u,k,id){
 if(!canWriteRecords(u,k)||!validWorkId(id)||!['contracts','content'].includes(k))return null;
 return db.prepare("SELECT r.id,r.title,r.revision,r.state,d.payload FROM staging_records r LEFT JOIN staging_record_details d ON d.record_id=r.id WHERE r.id=? AND r.kind=? AND r.owner_id=? AND "+live).bind(id,k,u.id,...args(u)).first();
}
async function write(db,u,k,id,rev,payload){
 const event=crypto.randomUUID();
 const marker='EXISTS (SELECT 1 FROM staging_record_events WHERE id=? AND record_id=?)';
 const financeGuard=k==='contracts'?" AND NOT EXISTS(SELECT 1 FROM staging_finance_cases f WHERE f.contract_id=staging_records.id AND (f.amount<>? OR f.currency<>?))":'';
 const financeArgs=k==='contracts'?[Number(payload.amount||0),payload.currency||'']:[];
 const result=await db.batch([
  db.prepare("INSERT INTO staging_record_events(id,record_id,actor_id,from_state,to_state,revision) SELECT ?,id,?,state,state,revision+1 FROM staging_records WHERE id=? AND kind=? AND owner_id=? AND revision=? AND "+live+financeGuard).bind(event,u.id,id,k,u.id,rev,...args(u),...financeArgs),
  db.prepare("INSERT INTO staging_record_details(record_id,payload) SELECT ?,? WHERE "+marker+" ON CONFLICT(record_id) DO UPDATE SET payload=excluded.payload").bind(id,JSON.stringify(payload),event,id),
  db.prepare("UPDATE staging_records SET revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND "+marker).bind(id,rev,event,id)
 ]);
 return result[2]?.meta?.changes===1;
}
export async function saveExtension(db,u,k,id,data){
 const row=await owned(db,u,k,id);if(!row||!revision(data.revision)||row.revision!==+data.revision)return false;
 let p=parse(row.payload);
 if(k==='contracts'){
  const party=text(data.party,160,true),number=text(data.number,80,true),notes=text(data.notes,3000),document_url=safeUrl(data.document_url);
  if(party===null||number===null||notes===null||document_url===null||!date(data.start)||!date(data.end)||(data.start&&data.end&&data.end<data.start)||!currencies.some(x=>x[0]===data.currency)||!/^(0|[1-9]\d{0,14})$/.test(data.amount))return false;
  p={...p,party,number,start:data.start,end:data.end,currency:data.currency,amount:data.amount,notes,document_url};
 }else{
  const title_fa=text(data.title_fa,160,true),body_fa=text(data.body_fa,5000,true),title_en=text(data.title_en,160),body_en=text(data.body_en,5000);
  if([title_fa,body_fa,title_en,body_en].some(x=>x===null)||!sections.some(x=>x[0]===data.section)||((!title_en)!==(!body_en)))return false;
  if(data.asset&&(!validWorkId(data.asset)||!await db.prepare("SELECT id FROM staging_media_assets WHERE id=? AND owner_id=? AND (archived=0 OR id=?) AND "+live).bind(data.asset,u.id,p.asset||'',...args(u)).first()))return false;
  p={title_fa,body_fa,title_en,body_en,section:data.section,asset:data.asset};
 }
 return write(db,u,k,id,+data.revision,p);
}
export async function editObligation(db,u,id,data){
 const row=await owned(db,u,'contracts',id);if(!row||!revision(data.revision)||row.revision!==+data.revision)return false;
 const p=parse(row.payload),items=Array.isArray(p.obligations)?p.obligations:[];
 if(data.action==='add'){
  const title=text(data.title,160,true),who=text(data.who,120,true);
  if(!title||!who||!data.due||!date(data.due)||items.length>=30)return false;
  items.push({id:crypto.randomUUID(),title,who,due:data.due,status:'open'});
 }else if(data.action==='toggle'){
  const item=items.find(x=>x.id===data.item);if(!item)return false;item.status=item.status==='done'?'open':'done';
 }else return false;
 return write(db,u,'contracts',id,+data.revision,{...p,obligations:items});
}
const mediaList=async(db,u)=>(await db.prepare("SELECT id,title,alt_fa,alt_en,mime,url,byte_size,revision,archived FROM staging_media_assets WHERE owner_id=? AND "+live+" ORDER BY created_at DESC LIMIT 100").bind(u.id,...args(u)).all()).results;
export async function extensionView(db,u,k,id){
 const row=await owned(db,u,k,id);if(!row)return '';
 const p=parse(row.payload),base='/staff/records/'+k+'/'+id,fields=hidden('csrf',u.csrf)+hidden('revision',row.revision);
 let form='';
 if(k==='contracts'){
  form=input('party','طرف قرارداد',p.party,'text',160)+input('number','شماره قرارداد',p.number,'text',80)+input('start','تاریخ آغاز',p.start,'date')+input('end','تاریخ پایان',p.end,'date')+select('currency','واحد مبلغ',currencies,p.currency||'IRT')+input('amount','ارزش توافق (عدد صحیح)',p.amount||'0','number')+area('notes','دامنه همکاری و شروط',p.notes,3000)+input('document_url','پیوند محفوظ سند (اختیاری)',p.document_url,'url',1000)+(p.document_url?'<p><a rel="noopener noreferrer" href="'+esc(p.document_url)+'">مشاهده سند پیوست</a></p>':'');
 }else{
  const media=await mediaList(db,u);
  form=input('title_fa','عنوان فارسی',p.title_fa,'text',160)+area('body_fa','متن فارسی',p.body_fa)+input('title_en','English title',p.title_en,'text',160)+area('body_en','English body',p.body_en)+select('section','نوع محتوا',sections,p.section||'news')+select('asset','رسانه مرتبط',[['','بدون رسانه'],...media.filter(m=>!m.archived||m.id===p.asset).map(m=>[m.id,m.title+(m.archived?' (بایگانی)':'')])],p.asset||'')+'<p><a href="/staff/media">مدیریت کتابخانه رسانه</a> · <a href="'+base+'/preview">پیش‌نمایش دوزبانه</a></p>';
 }
 let more='';
 if(k==='contracts'){
  const list=Array.isArray(p.obligations)?p.obligations:[];
  more='<article><h2>تعهدات و سررسیدها</h2><p>ثبت و پیگیری تعهدات؛ مبلغ در این بخش سند حسابداری نیست.</p>'+list.map(x=>'<p>'+esc(x.title)+' · '+esc(x.who)+' · '+esc(x.due)+' · '+(x.status==='done'?'انجام‌شده':'باز')+'</p><form method="post" action="'+base+'/obligation">'+fields+hidden('action','toggle')+hidden('item',x.id)+hidden('title','')+hidden('who','')+hidden('due','')+'<button>'+(x.status==='done'?'بازگشایی':'ثبت انجام')+'</button></form>').join('')+'<form method="post" action="'+base+'/obligation">'+fields+hidden('action','add')+hidden('item','')+input('title','عنوان تعهد','', 'text',160)+input('who','مسئول','', 'text',120)+input('due','سررسید','','date')+'<button>افزودن تعهد</button></form></article>';
 }
 return '<article><h2>'+(k==='contracts'?'مشخصات کامل قرارداد':'ویرایشگر محتوای فارسی و انگلیسی')+'</h2><form method="post" action="'+base+'/details">'+fields+form+'<button>ذخیره مشخصات</button></form></article>'+more;
}
export async function previewContent(db,u,id){
 if(!validWorkId(id)||!canReadRecords(u,'content'))return null;
 const row=await db.prepare("SELECT r.title,r.description,r.state,r.owner_id,d.payload FROM staging_records r LEFT JOIN staging_record_details d ON d.record_id=r.id WHERE r.id=? AND r.kind='content' AND (r.owner_id=? OR r.state='published') AND "+notArchived('r.owner_id')+" AND "+live).bind(id,u.id,...args(u)).first();
 if(!row)return null;const p=parse(row.payload);
 let cover='';
 if(p.asset){
  const a=await db.prepare("SELECT id,title,alt_fa,alt_en,mime,url FROM staging_media_assets WHERE id=? AND owner_id=?").bind(p.asset,row.owner_id).first();
  if(a)cover=a.url?'<p><a rel="noopener noreferrer" href="'+esc(a.url)+'">مشاهده رسانه: '+esc(a.title)+'</a></p>':'<img loading="lazy" style="max-width:100%;max-height:360px" src="/staff/media/'+esc(a.id)+'" alt="'+esc(a.alt_fa)+'">';
 }
 return '<p><a href="/staff/records/content">بازگشت</a></p><h1>پیش‌نمایش محتوا (انتشار داخلی)</h1>'+cover+'<article lang="fa" dir="rtl"><h2>'+esc(p.title_fa||row.title)+'</h2><p class="work-summary">'+esc(p.body_fa||row.description)+'</p></article>'+(p.title_en?'<article lang="en" dir="ltr"><h2>'+esc(p.title_en)+'</h2><p class="work-summary">'+esc(p.body_en)+'</p></article>':'<p>نسخه انگلیسی هنوز ثبت نشده است.</p>');
}
export const mediaAllowed=u=>u?.role==='content_manager'&&validWorkId(u.id);
export async function mediaView(db,u){
 if(!mediaAllowed(u))return null;
 const rows=await mediaList(db,u),csrf=hidden('csrf',u.csrf);
 return '<p><a href="/staff">بازگشت به داشبورد</a> · <a href="/staff/records/content">محتوا</a></p><h1>کتابخانه رسانه</h1><p>تصویر JPEG/PNG/WebP حداکثر ۲۵۶ کیلوبایت، یا ثبت نشانی HTTPS فایل‌های بزرگ. فقط داخلی؛ حداکثر ۱۰۰ رسانه در کل محیط.</p><article><h2>بارگذاری تصویر</h2><form method="post" action="/staff/media/upload" enctype="multipart/form-data">'+csrf+input('title','عنوان')+input('alt_fa','توضیح فارسی','', 'text',200)+input('alt_en','English alt','', 'text',200)+'<label>فایل<input type="file" name="file" accept="image/png,image/jpeg,image/webp" required></label><button>بارگذاری</button></form></article><article><h2>ثبت رسانه با پیوند</h2><form method="post" action="/staff/media/link">'+csrf+input('title','عنوان')+input('alt_fa','توضیح فارسی','', 'text',200)+input('alt_en','English alt','', 'text',200)+input('url','نشانی HTTPS','','url',1000)+'<button>ثبت پیوند</button></form></article>'+rows.map(a=>'<article><h2>'+esc(a.title)+'</h2>'+(a.url?'<a rel="noopener noreferrer" href="'+esc(a.url)+'">مشاهده پیوند</a>':'<img style="max-width:220px;max-height:160px" loading="lazy" alt="'+esc(a.alt_fa)+'" src="/staff/media/'+esc(a.id)+'">')+'<p>'+esc(a.alt_fa)+' · '+esc(a.alt_en)+'</p><form method="post" action="/staff/media/edit">'+csrf+hidden('id',a.id)+hidden('revision',a.revision)+input('title','عنوان',a.title)+input('alt_fa','توضیح فارسی',a.alt_fa,'text',200)+input('alt_en','English alt',a.alt_en,'text',200)+select('archived','وضعیت',[['0','فعال'],['1','بایگانی']],String(a.archived))+'<button>ذخیره تغییرات</button></form></article>').join('');
}
const maxBytes=256*1024;
export async function boundedMultipart(request){
 if(!/^multipart\/form-data;/i.test(request.headers.get('Content-Type')||''))throw new TypeError('Invalid form');
 const limit=maxBytes+8192;const reader=request.body.getReader();const chunks=[];let size=0;
 try{for(;;){const x=await reader.read();if(x.done)break;size+=x.value.length;if(size>limit){await reader.cancel();throw new TypeError('Too large')}chunks.push(x.value);}}finally{reader.releaseLock()}
 const b=new Uint8Array(size);let offset=0;for(const x of chunks){b.set(x,offset);offset+=x.length}
 const f=await new Response(b,{headers:{'Content-Type':request.headers.get('Content-Type')}}).formData();
 const allowed=['csrf','title','alt_fa','alt_en','file'];if([...f.keys()].length!==5||allowed.some(k=>f.getAll(k).length!==1))throw new TypeError('Invalid fields');
 return Object.fromEntries(f);
}
function guessedMime(b){
 if(b.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n))return 'image/png';
 if(b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b.length>=12&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP')return 'image/webp';
 return null;
}
export async function addMedia(db,u,d,uploaded=false){
 if(!mediaAllowed(u))return false;
 const title=text(d.title,120,true),fa=text(d.alt_fa,200),en=text(d.alt_en,200);if(!title||fa===null||en===null)return false;
 let mime='link',body='',url='',size=0;
 if(uploaded){
  if(!d.file||typeof d.file.arrayBuffer!=='function'||d.file.size<1||d.file.size>maxBytes)return false;
  const bytes=new Uint8Array(await d.file.arrayBuffer());mime=guessedMime(bytes);if(!mime||mime!==d.file.type)return false;
  size=bytes.length;let binary='';for(let i=0;i<size;i+=8192)binary+=String.fromCharCode(...bytes.slice(i,i+8192));body=btoa(binary);
 }else{
  try{const v=new URL(d.url);if(v.protocol!=='https:'||v.username||v.password||v.href.length>1000)return false;url=v.href}catch{return false}
 }
 const r=await db.prepare("INSERT INTO staging_media_assets(id,owner_id,title,alt_fa,alt_en,mime,body,url,byte_size) SELECT ?,?,?,?,?,?,?,?,? WHERE "+live+" AND (SELECT COUNT(*) FROM staging_media_assets WHERE "+notArchived('staging_media_assets.owner_id')+")<100").bind(crypto.randomUUID(),u.id,title,fa,en,mime,body,url,size,...args(u)).run();
 return r.meta.changes===1;
}
export async function mediaBinary(db,u,id){
 if(!validWorkId(id)||!canReadRecords(u,'content'))return null;
 const r=await db.prepare("SELECT a.mime,a.body FROM staging_media_assets a WHERE a.id=? AND a.mime IN ('image/png','image/jpeg','image/webp') AND "+notArchived('a.owner_id')+" AND (a.owner_id=? OR EXISTS (SELECT 1 FROM staging_records r JOIN staging_record_details d ON r.id=d.record_id WHERE r.kind='content' AND r.state='published' AND r.owner_id=a.owner_id AND json_extract(d.payload,'$.asset')=a.id)) AND "+live).bind(id,u.id,...args(u)).first();
 if(!r)return null;return new Response(Uint8Array.from(atob(r.body),x=>x.charCodeAt(0)),{headers:{'Content-Type':r.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"}});
}

export async function editMedia(db,u,d){
 if(!mediaAllowed(u)||!validWorkId(d.id)||!revision(d.revision)||!['0','1'].includes(d.archived))return false;
 const title=text(d.title,120,true),fa=text(d.alt_fa,200),en=text(d.alt_en,200);
 if(!title||fa===null||en===null)return false;
 const r=await db.prepare("UPDATE staging_media_assets SET title=?,alt_fa=?,alt_en=?,archived=?,revision=revision+1 WHERE id=? AND owner_id=? AND revision=? AND "+live).bind(title,fa,en,+d.archived,d.id,u.id,+d.revision,...args(u)).run();
 return r.meta.changes===1;
}
