import {submitLead,memberLeadPanel} from './sales-leads.js';
import {memberSales} from './member-sales.js';
import {memberRevenue} from './member-revenue.js';
import {esc,isRaster,MAX_IMAGE,MAX_ITEMS,MEDIA_BUDGET} from './media.js';
import {validOrigin,validCsrf,configured} from './auth.js';
import {recordId,boundedForm} from './operations.js';
import {publicCss} from './public-style.js';
const cookieName='__Host-diba_member',ttl=7200;
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const validKey=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const now=()=>Math.floor(Date.now()/1000);
const cookie=(v,age)=>cookieName+'='+v+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
const eligible="c.stage IN ('prospect','active') AND m.membership_status IN ('candidate','active') AND (NOT EXISTS(SELECT 1 FROM membership_enrollments e WHERE e.partner_id=c.id) OR EXISTS(SELECT 1 FROM membership_enrollments e WHERE e.partner_id=c.id AND e.status='active'))";
const accountFrom=' FROM portal_accounts a JOIN crm_partners c ON c.id=a.partner_id JOIN member_profiles m ON m.partner_id=a.partner_id WHERE a.enabled=1 AND '+eligible;
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const redirect=(path,extra={})=>new Response(null,{status:303,headers:{...headers,Location:path,...extra}});
const page=(body,status=200,extra={})=>new Response('<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>پورتال اعضا | دیبامدیا</title><style>'+publicCss+'.portal{max-width:1000px;margin:auto;padding:24px}.portal article{background:#fff;border:1px solid #dce4e0;padding:22px;border-radius:14px;margin:18px 0}.portal label{display:block;margin:12px 0}.portal input:not([type=checkbox]),.portal select,.portal textarea{display:block;width:100%;padding:10px;background:#fff;border:1px solid #b9c9c2;border-radius:8px;color:#152b28;font:inherit}.portal textarea{min-height:90px}.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px}.portal p{overflow-wrap:anywhere}.portal button{cursor:pointer}.portal img{max-width:100%;max-height:240px;object-fit:contain}</style></head><body><header class="top"><div class="wrap navrow"><a class="brand" href="/"><img src="/assets/img/mark.png" alt="">دیبامدیا</a><a href="/portal/">پورتال اعضا</a></div></header><main class="portal">'+body+'</main></body></html>',{status,headers:{...headers,...extra}});
const login=msg=>page('<article><h1>ورود اعضا و شرکت‌ها</h1><p>کلید اختصاصی را از مدیر دیبامدیا دریافت کنید. این کلید را محرمانه نگه دارید.</p>'+(msg?'<p>'+esc(msg)+'</p>':'')+'<form method="post" action="/portal/login"><label>کلید ورود<input type="password" name="key" required maxlength="64" minlength="64" autocomplete="current-password" dir="ltr"></label><button class="btn">ورود</button></form><p><a href="/#membership">درخواست همکاری و عضویت</a></p></article>',msg?403:200);
async function identify(request,db){
 const values=(request.headers.get('Cookie')||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(cookieName+'='));
 if(values.length!==1||new URL(request.url).protocol!=='https:')return null;
 const token=values[0].slice(cookieName.length+1);if(!validKey(token))return null;
 const session=await hash('session:'+token);
 const r=await db.prepare('SELECT a.partner_id,c.title,m.slug,m.revision'+accountFrom+' AND a.session_hash=? AND a.expires>?').bind(session,now()).first();
 return r?{...r,session,csrf:await hash('csrf:'+token)}:null;
}
export async function issuePortal(db,id,actor,action,confirmed){
 if(!recordId(id)||confirmed!=='yes')throw new TypeError('Invalid access request');
 if(action==='revoke'){
  const result=await db.batch([db.prepare('UPDATE portal_accounts SET enabled=0,session_hash=NULL,expires=0,updated_at=CURRENT_TIMESTAMP WHERE partner_id=?').bind(id),db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'portal_revoke',partner_id FROM portal_accounts WHERE partner_id=? AND changes()=1").bind(actor.email,id)]);
  return {saved:result[0].meta.changes===1};
 }
 if(action!=='issue')throw new TypeError('Invalid action');
 const key=random(),digest=await hash('credential:'+key);
 const r=await db.batch([
 db.prepare("INSERT INTO portal_accounts(partner_id,credential_hash,enabled) SELECT c.id,?,1 FROM crm_partners c JOIN member_profiles m ON m.partner_id=c.id WHERE c.id=? AND "+eligible+" ON CONFLICT(partner_id) DO UPDATE SET credential_hash=excluded.credential_hash,enabled=1,session_hash=NULL,expires=0,updated_at=CURRENT_TIMESTAMP").bind(digest,id),
 db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'portal_issue',partner_id FROM portal_accounts WHERE partner_id=? AND changes()=1").bind(actor.email,id)]);
 return {saved:r[0].meta.changes===1,key};
}
const pf={name_fa:['نام فارسی',180],name_en:['نام انگلیسی',180],description_fa:['معرفی فارسی',4000],description_en:['معرفی انگلیسی',4000],specialty_fa:['تخصص فارسی',500],specialty_en:['تخصص انگلیسی',500],capacity_fa:['ظرفیت همکاری فارسی',1000],capacity_en:['ظرفیت همکاری انگلیسی',1000],location_fa:['موقعیت عمومی فارسی',180],location_en:['موقعیت عمومی انگلیسی',180],website:['وب‌سایت HTTPS',1000],category:['حوزه فعالیت',30,['animation','film','game','publishing','manufacturing','distribution','services','other']]};
const wf={slug:['شناسه انگلیسی',100],title_fa:['عنوان فارسی',180],title_en:['عنوان انگلیسی',180],description_fa:['معرفی فارسی',4000],description_en:['معرفی انگلیسی',4000],category:['نوع اثر',30,['animation','game','character','film','publishing','merchandise','other']],genre:['ژانر',100],audience:['مخاطب',30,['','preschool','children','teens','family','adult','all']],readiness:['مرحله تولید',30,['','concept','development','production','complete']],rights_fa:['حقوق قابل عرضه فارسی',1500],rights_en:['حقوق قابل عرضه انگلیسی',1500],markets:['بازار هدف',30,['','domestic','international','both']],cooperation:['مدل همکاری',30,['','sales','licensing','coproduction','investment','product','other']],trailer_url:['تیزر HTTPS',1000],deck_url:['پرونده عمومی HTTPS',1000]};
const optionLabels={animation:'پویانمایی',film:'فیلم و سریال',game:'بازی',publishing:'نشر',manufacturing:'تولید محصول',distribution:'فروش و توزیع',services:'خدمات خلاق',other:'سایر',character:'شخصیت و برند',merchandise:'محصول جانبی',preschool:'خردسال',children:'کودک',teens:'نوجوان',family:'خانواده',adult:'بزرگسال',all:'همه سنین',concept:'ایده',development:'توسعه',production:'در تولید',complete:'آماده عرضه',domestic:'داخلی',international:'بین‌المللی',both:'هر دو',sales:'فروش و توزیع',licensing:'مجوز بهره‌برداری',coproduction:'تولید مشترک',investment:'سرمایه‌گذاری',product:'توسعه محصول'};
const formFields=(spec,v)=>Object.entries(spec).map(([k,[label,max,choices]])=>'<label>'+label+(choices?'<select name="'+k+'">'+choices.map(c=>'<option value="'+c+'"'+(c===v[k]?' selected':'')+'>'+esc(optionLabels[c]||'نامشخص')+'</option>').join('')+'</select>':max>=500&& !['website','trailer_url','deck_url'].includes(k)?'<textarea name="'+k+'" maxlength="'+max+'" dir="auto">'+esc(v[k])+'</textarea>':'<input name="'+k+'" value="'+esc(v[k])+'" maxlength="'+max+'" dir="auto">')+'</label>').join('');
const statuses={review:'در انتظار بررسی',accepted:'پذیرفته‌شده برای پیش‌نویس',rejected:'رد یا نیازمند اصلاح',applying:'در حال ثبت'};
const accountGuard="EXISTS(SELECT 1"+accountFrom+" AND a.partner_id=? AND a.session_hash=? AND a.expires>?)";
async function multipart(request){
 if(!validOrigin(request)||!/^multipart\/form-data;/i.test(request.headers.get('Content-Type')||''))throw new TypeError('Invalid form');
 const reader=request.body?.getReader();if(!reader)throw new TypeError('Missing form');
 const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_IMAGE+100000){await reader.cancel();throw new TypeError('Too large');}chunks.push(value);}}finally{reader.releaseLock();}
 const data=await new Response(new Blob(chunks),{headers:{'Content-Type':request.headers.get('Content-Type')}}).formData();
 for(const k of data.keys())if(data.getAll(k).length!==1)throw new TypeError('Duplicate field');
 return data;
}
async function submit(db,actor,data){
 const kind=data.get('kind');if(!['profile','work'].includes(kind)||data.get('confirm')!=='yes')throw new TypeError('Invalid submission');
 const spec=kind==='profile'?pf:wf,v={};
 for(const [k,[,max,choices]] of Object.entries(spec)){let s=data.get(k);if(typeof s!=='string'||s.length>max)throw new TypeError('Invalid '+k);s=s.trim();if(choices&&!choices.includes(s))throw new TypeError('Invalid option');
  if(['website','trailer_url','deck_url'].includes(k)&&s){let u;try{u=new URL(s);}catch{throw new TypeError('Invalid URL');}if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||u.href.length>max)throw new TypeError('Invalid URL');s=u.href;}v[k]=s;
 }
 const target=data.get('target')||'',rev=Number(data.get('revision'));if(!/^\d+$/.test(data.get('revision')||'')||!Number.isSafeInteger(rev))throw new TypeError('Invalid revision');
 if(kind==='profile'){
  if(target!==actor.partner_id||!v.name_fa&&!v.name_en)throw new TypeError('Invalid profile');
  const current=await db.prepare('SELECT revision,draft FROM member_profiles WHERE partner_id=?').bind(actor.partner_id).first();if(!current||current.revision!==rev)return false;
 }else{
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.slug)||!v.title_fa&&!v.title_en)throw new TypeError('Invalid work');
  if(target){if(!recordId(target))throw new TypeError('Invalid target');const w=await db.prepare("SELECT id FROM ip_catalog WHERE id=? AND partner_id=? AND status='draft' AND revision=?").bind(target,actor.partner_id,rev).first();if(!w)return false;}
  else if(rev!==0)throw new TypeError('Invalid revision');
  if(await db.prepare('SELECT id FROM ip_catalog WHERE slug=? AND id<>?').bind(v.slug,target).first())return false;
 }
 const image=data.get('image'),slot=data.get('image_slot')||'';
 let bytes=null,mime=null,imageId=null;
 if(image instanceof File&&image.size){if(image.size>MAX_IMAGE||!['logo','cover','poster'].includes(slot)||(kind==='profile'?slot==='poster':slot!=='poster'))throw new TypeError('Invalid image');bytes=new Uint8Array(await image.arrayBuffer());if(!isRaster(bytes,image.type))throw new TypeError('Invalid image');mime=image.type;imageId=crypto.randomUUID();}
 v.image_slot=imageId?slot:'';
 const id=crypto.randomUUID();
 const r=await db.prepare("INSERT INTO portal_submissions(id,partner_id,kind,target_id,base_revision,payload,state,image_id,image_mime,image_data,image_bytes) SELECT ?,?,?,?,?,?,'review',?,?,?,? WHERE "+accountGuard+" AND (SELECT COUNT(*) FROM portal_submissions WHERE partner_id=? AND state='review')<10 AND (SELECT COUNT(*) FROM portal_submissions WHERE partner_id=? AND created_at>=datetime('now','-1 day'))<15 AND (SELECT COUNT(*) FROM portal_submissions WHERE state='review')<100 AND (SELECT COALESCE(SUM(image_bytes),0) FROM portal_submissions)+?<=20000000").bind(id,actor.partner_id,kind,target||null,rev,JSON.stringify(v),imageId,mime,bytes?bytes.buffer:null,bytes?.length||0,actor.partner_id,actor.session,now(),actor.partner_id,actor.partner_id,bytes?.length||0).run();
 return r.meta.changes===1;
}
async function imageResponse(db,id,partner=null){
 if(!recordId(id))return new Response('Not found',{status:404,headers});
 const row=await db.prepare('SELECT image_mime,image_data,image_bytes FROM portal_submissions WHERE id=? AND image_data IS NOT NULL'+(partner?' AND partner_id=?':'')).bind(id,...(partner?[partner]:[])).first();
 return row?new Response(new Uint8Array(row.image_data),{headers:{'Content-Type':row.image_mime,'Content-Length':String(row.image_bytes),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin'}}):new Response('Not found',{status:404,headers});
}
export const adminPortalImage=(db,id)=>imageResponse(db,id);
export async function portal(request,env){
 const db=env.CMS_DB,url=new URL(request.url),path=url.pathname;
 if(!configured(env))return page('<h1>پورتال موقتاً در دسترس نیست</h1>',503);
 try{
  if(path==='/portal/login'&&request.method==='POST'){
   const data=await boundedForm(request,1024);if(!validKey(data.key))return login('کلید ورود معتبر نیست.');
   const token=random(),session=await hash('session:'+token),digest=await hash('credential:'+data.key);
   const r=await db.prepare("UPDATE portal_accounts SET session_hash=?,expires=? WHERE credential_hash=? AND enabled=1 AND partner_id IN (SELECT c.id FROM crm_partners c JOIN member_profiles m ON m.partner_id=c.id WHERE "+eligible+")").bind(session,now()+ttl,digest).run();
   return r.meta.changes===1?redirect('/portal/',{'Set-Cookie':cookie(token,ttl)}):login('کلید ورود معتبر نیست.');
  }
  const actor=await identify(request,db);
  if(!actor)return request.method==='GET'?login():page('<h1>ورود لازم است</h1>',403);
  if(request.method==='POST'&&path==='/portal/logout'){
   const data=await boundedForm(request,1024);if(!await validCsrf(request,env,actor,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403);
   await db.prepare('UPDATE portal_accounts SET session_hash=NULL,expires=0 WHERE partner_id=? AND session_hash=?').bind(actor.partner_id,actor.session).run();return redirect('/portal/',{'Set-Cookie':cookie('',0)});
  }
  if(request.method==='POST'&&path==='/portal/submit'){
   const data=await multipart(request);if(!await validCsrf(request,env,actor,data.get('csrf')))return page('<h1>درخواست نامعتبر</h1>',403);
   return await submit(db,actor,data)?redirect('/portal/?done=1'):page('<h1>ثبت انجام نشد</h1><p>نسخه پرونده تغییر کرده، شناسه تکراری است یا سقف ارسال تکمیل شده است.</p><a href="/portal/">بازگشت</a>',409);
  }
  if(request.method==='POST'&&path==='/portal/sales/lead'){
   const data=await boundedForm(request,32000);
   if(!await validCsrf(request,env,actor,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403);
   return await submitLead(db,data,actor)?redirect('/portal/sales'):page('<h1>ثبت انجام نشد</h1><a href="/portal/sales">بازگشت</a>',409);
  }
  if(request.method==='GET'&&path==='/portal/sales'){const body=await memberSales(db,actor);return body?page(body+await memberLeadPanel(db,actor)):page('<h1>دسترسی نمایندگی فعال لازم است</h1>',403);}
  if(request.method==='GET'&&path==='/portal/revenue')return page(await memberRevenue(db,actor));
  if(request.method==='GET'&&path.startsWith('/portal/image/'))return imageResponse(db,path.split('/').at(-1),actor.partner_id);
  if(request.method!=='GET'||!['/portal','/portal/'].includes(path))return page('<h1>صفحه یافت نشد</h1>',404);
  const m=await db.prepare('SELECT draft,revision FROM member_profiles WHERE partner_id=?').bind(actor.partner_id).first();
  const {results:works}=await db.prepare("SELECT id,slug,title_fa,title_en,status,revision FROM ip_catalog WHERE partner_id=? ORDER BY updated_at DESC LIMIT 100").bind(actor.partner_id).all();
  const {results:history}=await db.prepare('SELECT id,kind,payload,state,review_note,image_bytes,created_at FROM portal_submissions WHERE partner_id=? ORDER BY created_at DESC LIMIT 50').bind(actor.partner_id).all();
  const edit=url.searchParams.get('work');let w={};if(edit){if(!recordId(edit))throw new TypeError('Invalid id');w=await db.prepare("SELECT * FROM ip_catalog WHERE id=? AND partner_id=? AND status='draft'").bind(edit,actor.partner_id).first();if(!w)return page('<h1>اثر قابل ویرایش نیست</h1>',404);}
  const form=(kind,v,target,rev)=>'<form method="post" enctype="multipart/form-data" action="/portal/submit">'+hidden('csrf',actor.csrf)+hidden('kind',kind)+hidden('target',target)+hidden('revision',rev)+'<div class="fields">'+formFields(kind==='profile'?pf:wf,v)+'</div><label>تصویر اختیاری (PNG / JPEG / WebP، حداکثر ۱ مگابایت)<input type="file" name="image" accept="image/png,image/jpeg,image/webp"></label>'+(kind==='profile'?'<label>جایگاه تصویر<select name="image_slot"><option value="logo">لوگو</option><option value="cover">کاور</option></select></label>':hidden('image_slot','poster'))+'<label><input type="checkbox" name="confirm" value="yes" required> اختیار ارسال اطلاعات و تصویر برای بررسی دیبامدیا را دارم.</label><button class="btn">ارسال برای بررسی</button></form>';
  return page('<h1>'+esc(actor.title)+'</h1><p>پورتال اختصاصی شرکت؛ تغییرات تا بررسی مدیر عمومی نمی‌شوند.</p><p><a href="/portal/revenue">درآمد و تسویه‌حساب من</a> · <a href="/portal/sales">پنل نمایندگان تجاری</a></p><form method="post" action="/portal/logout">'+hidden('csrf',actor.csrf)+'<button class="btn secondary">خروج</button></form>'+(url.searchParams.has('done')?'<p>درخواست برای بررسی ثبت شد.</p>':'')+'<article><h2>پروفایل و ظرفیت‌ها</h2>'+form('profile',JSON.parse(m.draft),actor.partner_id,m.revision)+'</article><article><h2>'+ (edit?'ویرایش پیش‌نویس اثر':'ثبت اثر یا محصول جدید')+'</h2>'+form('work',w,edit||'',w.revision||0)+(edit?'<a href="/portal/">ثبت اثر جدید</a>':'')+'</article><article><h2>آثار شرکت</h2>'+ (works.length?works.map(x=>'<p>'+esc(x.title_fa||x.title_en)+' — '+esc(x.status==='published'?'منتشرشده':x.status==='draft'?'پیش‌نویس':'بایگانی')+(x.status==='draft'?' · <a href="/portal/?work='+esc(x.id)+'">پیشنهاد ویرایش</a>':'')+'</p>').join(''):'<p>هنوز اثری ثبت نشده است.</p>')+'</article><article><h2>سوابق ارسال</h2>'+history.map(x=>{const v=JSON.parse(x.payload);return '<p><b>'+esc(x.kind==='profile'?'پروفایل':v.title_fa||v.title_en)+'</b> — '+esc(statuses[x.state])+' · '+esc(x.created_at)+(x.review_note?' — '+esc(x.review_note):'')+(x.image_bytes?'<br><img src="/portal/image/'+esc(x.id)+'" alt="تصویر پیشنهادی">':'')+'</p>';}).join('')+'</article>');
 }catch(e){return page('<h1>درخواست انجام نشد</h1><p>اطلاعات و تصویر را بررسی و دوباره تلاش کنید.</p><a href="/portal/">بازگشت</a>',e instanceof TypeError?400:503);}
}
export async function reviewPortal(db,data,actor){
 const id=data.id,decision=data.decision,note=data.note;
 if(!recordId(id)||!['accept','reject'].includes(decision)||typeof note!=='string'||note.length>1000||data.confirm!=='yes')throw new TypeError('Invalid review');
 const s=await db.prepare("SELECT id,partner_id,kind,target_id,base_revision,payload,state,image_id,image_bytes FROM portal_submissions WHERE id=?").bind(id).first();
 if(!s||s.state!=='review')return false;
 if(decision==='reject'){
  const r=await db.batch([db.prepare("UPDATE portal_submissions SET state='rejected',review_note=?,reviewed_at=CURRENT_TIMESTAMP,image_data=NULL,image_bytes=0 WHERE id=? AND state='review'").bind(note,id),db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'portal_reject',id FROM portal_submissions WHERE id=? AND changes()=1").bind(actor.email,id)]);
  return r[0].meta.changes===1;
 }
 const v=JSON.parse(s.payload),slot=v.image_slot;delete v.image_slot;
 const profile=s.kind==='profile',target=s.target_id||s.id;
 let guard,args;
 if(profile){guard="EXISTS(SELECT 1 FROM member_profiles WHERE partner_id=? AND revision=?)";args=[s.partner_id,s.base_revision];}
 else{
  guard="NOT EXISTS(SELECT 1 FROM ip_catalog WHERE slug=? AND id<>?)";args=[v.slug,target];
  if(s.target_id){guard+=" AND EXISTS(SELECT 1 FROM ip_catalog WHERE id=? AND partner_id=? AND revision=? AND status='draft')";args.push(target,s.partner_id,s.base_revision);}
 }
 if(s.image_id){
  if(profile)v[slot]=s.image_id;else v.poster_media_id=s.image_id;
 }
 const source=" FROM portal_submissions WHERE id=? AND state='applying'";
 const exists="EXISTS(SELECT 1 FROM portal_submissions WHERE id=? AND state='applying')";
 const begin=db.prepare("UPDATE portal_submissions SET state='applying' WHERE id=? AND state='review' AND "+guard+" AND EXISTS(SELECT 1 FROM crm_partners c JOIN member_profiles m ON m.partner_id=c.id WHERE c.id=? AND "+eligible+") AND (image_bytes=0 OR ((SELECT COALESCE(SUM(bytes),0) FROM media)+image_bytes<=? AND (SELECT COUNT(*) FROM media)<?))").bind(id,...args,s.partner_id,MEDIA_BUDGET,MAX_ITEMS);
 const statements=[begin];
 if(s.image_id){
  statements.push(db.prepare("INSERT INTO media(id,object_key,mime,bytes,alt_fa,alt_en) SELECT image_id,'d1/'||image_id,image_mime,image_bytes,'',''"+source).bind(id),
  db.prepare("INSERT INTO media_files(id,filename,data) SELECT image_id,'member-upload-'||image_id,image_data"+source).bind(id));
 }
 if(profile){
  statements.push(db.prepare("UPDATE member_profiles SET draft=json_patch(draft,?),revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE partner_id=? AND "+exists).bind(JSON.stringify(v),s.partner_id,id));
 }else{
  const keys=Object.keys(wf);if(s.image_id)keys.push('poster_media_id');
  if(s.target_id)statements.push(db.prepare('UPDATE ip_catalog SET '+keys.map(k=>k+'=?').join(',')+',revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND '+exists).bind(...keys.map(k=>v[k]),target,id));
  else statements.push(db.prepare('INSERT INTO ip_catalog(id,partner_id,status,'+keys.join(',')+") SELECT ?,?,'draft',"+keys.map(()=>'?').join(',')+source).bind(target,s.partner_id,...keys.map(k=>v[k]),id),db.prepare('INSERT INTO ip_catalog_private(ip_id) SELECT ?'+source).bind(target,id));
 }
 statements.push(db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'portal_accept',id"+source).bind(actor.email,id),
 db.prepare("UPDATE portal_submissions SET state='accepted',target_id=?,review_note=?,reviewed_at=CURRENT_TIMESTAMP,image_data=NULL,image_bytes=0 WHERE id=? AND state='applying'").bind(target,note,id));
 const result=await db.batch(statements);return result[0].meta.changes===1;
}
export async function portalAdmin(db,actor,params){
 const id=params.get('id');
 if(id){
  if(!recordId(id))throw new TypeError('Invalid id');
  const s=await db.prepare('SELECT s.id,s.partner_id,s.kind,s.target_id,s.base_revision,s.payload,s.state,s.image_bytes,s.review_note,c.title FROM portal_submissions s JOIN crm_partners c ON c.id=s.partner_id WHERE s.id=?').bind(id).first();if(!s)throw new TypeError('Unknown submission');
  const v=JSON.parse(s.payload),spec=s.kind==='profile'?pf:wf;
  return '<div class="titlebar"><h1>درخواست '+esc(s.title)+'</h1><a href="/admin/portal">بازگشت</a></div><article><p>'+statuses[s.state]+'</p><div class="crm-fields">'+Object.entries(spec).map(([k,[label]])=>'<div><small>'+esc(label)+'</small><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(v[k])+'</p></div>').join('')+'</div>'+(s.image_bytes?'<p>تصویر پیشنهادی</p><img src="/admin/portal/image/'+esc(id)+'" style="max-width:100%;max-height:300px" alt="تصویر پیشنهادی">':'')+'<p>'+esc(s.review_note)+'</p>'+(s.state==='review'?'<form method="post" action="/admin/portal/review">'+hidden('csrf',actor.csrf)+hidden('id',id)+'<label>بازخورد قابل مشاهده برای عضو<textarea name="note" maxlength="1000"></textarea></label><label><input type="checkbox" name="confirm" value="yes" required> تغییرات و مجوز تصویر را بررسی کردم؛ پذیرش تنها پیش‌نویس را تغییر می‌دهد.</label><p><button name="decision" value="accept">پذیرش برای پیش‌نویس</button> <button class="secondary" name="decision" value="reject">رد / درخواست اصلاح</button></p></form>':'')+(s.state==='accepted'?'<p><a class="btn" href="/admin/'+(s.kind==='profile'?'members':'catalog')+'?id='+esc(s.target_id)+'">باز کردن پیش‌نویس برای انتشار مستقل</a></p>':'')+'</article>';
 }
 const {results:partners}=await db.prepare("SELECT c.id,c.title,c.stage,m.membership_status,a.enabled FROM crm_partners c JOIN member_profiles m ON m.partner_id=c.id LEFT JOIN portal_accounts a ON a.partner_id=c.id ORDER BY c.title LIMIT 200").all();
 const {results:queue}=await db.prepare("SELECT s.id,s.kind,s.state,s.created_at,c.title FROM portal_submissions s JOIN crm_partners c ON c.id=s.partner_id ORDER BY CASE WHEN s.state='review' THEN 0 ELSE 1 END,s.created_at DESC LIMIT 100").all();
 return '<div class="titlebar"><h1>مدیریت پورتال اعضا</h1><a class="btn secondary" href="/portal/" target="_blank" rel="noopener">ورود اعضا</a></div><article><h2>صف بررسی درخواست‌ها</h2>'+(queue.length?queue.map(s=>'<a class="track" href="/admin/portal?id='+esc(s.id)+'"><b>'+esc(s.title)+' · '+(s.kind==='profile'?'پروفایل':'اثر')+'</b><span>'+esc(statuses[s.state])+' · '+esc(s.created_at)+'</span></a>').join(''):'<p>هنوز درخواستی ارسال نشده است.</p>')+'</article><article><h2>دسترسی شرکت‌ها</h2><p>پس از احراز هویت نماینده شرکت، کلید اختصاصی را ایجاد و از مسیر امن به خود او تحویل دهید. کلید فقط یک‌بار نمایش داده می‌شود؛ صدور دوباره کلید قبلی و نشست قبلی را باطل می‌کند.</p>'+(partners.length?partners.map(p=>'<div class="panel" style="margin:12px 0"><h3><a href="/admin/members?id='+esc(p.id)+'">'+esc(p.title)+'</a></h3><p>'+ (p.enabled?'دسترسی صادر شده':'بدون دسترسی فعال')+'</p><form method="post" action="/admin/portal/access">'+hidden('csrf',actor.csrf)+hidden('id',p.id)+'<label><input type="checkbox" name="confirm" value="yes" required> نماینده شرکت را بررسی کرده‌ام و این اقدام را تأیید می‌کنم.</label><p><button name="action" value="issue">صدور / تعویض کلید</button>'+(p.enabled?' <button class="secondary" name="action" value="revoke">لغو دسترسی</button>':'')+'</p></form></div>').join(''):'<p>ابتدا یک شرکت و پروفایل آن را در CRM ثبت کنید.</p>')+'</article>';
}
