import {esc} from './media.js';
import {configured,validCsrf} from './auth.js';
import {boundedForm,recordId,assets,assetsEn,markets,marketEn,services,servicesEn,stages} from './operations.js';
import {scoreMatch} from './matching.js';
import {publicCss} from './public-style.js';
const name='__Host-diba_buyer',ttl=7200;
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const validKey=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const now=()=>Math.floor(Date.now()/1000);
const cookie=(v,age)=>name+'='+v+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
const h={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const l=(en,fa,english)=>en?english:fa;
const urlFor=(en,extra={})=>'/buyer/?'+new URLSearchParams({lang:en?'en':'fa',...extra}).toString();
const action=(en,path)=>'/buyer/'+path+'?lang='+(en?'en':'fa');
const redirect=(en,extra={},data={})=>new Response(null,{status:303,headers:{...h,Location:urlFor(en,data),...extra}});
const page=(en,body,status=200)=>new Response('<!doctype html><html lang="'+(en?'en':'fa')+'" dir="'+(en?'ltr':'rtl')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+l(en,'پورتال خریداران','Buyer workspace')+' | Diba Media</title><style>'+publicCss+'.buyer{max-width:1120px;margin:auto;padding:24px}.buyer article{background:white;border:1px solid #dce4e0;border-radius:14px;padding:20px;margin:16px 0}.buyer label{display:block;margin:10px 0}.buyer input,.buyer select,.buyer textarea{display:block;width:100%;padding:10px;font:inherit;border:1px solid #b7c8c1;border-radius:8px;background:white;color:#152b28}.buyer input[type=checkbox]{display:inline;width:auto}.buyer textarea{min-height:100px}.buyer-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:14px}.buyer-grid article{margin:0;display:flex;flex-direction:column;gap:8px}.buyer-grid img{width:100%;height:160px;object-fit:contain;background:#eef3ef;border-radius:8px}.buyer-grid .btn{margin:4px 0}.buyer p{overflow-wrap:anywhere;white-space:pre-wrap}.buyer button{cursor:pointer}.buyer .tabs{display:flex;gap:10px;flex-wrap:wrap}</style></head><body><header class="top"><div class="wrap navrow"><a class="brand" href="'+(en?'/en/':'/')+'"><img src="/assets/img/mark.png" alt="">'+l(en,'دیبامدیا','Diba Media')+'</a><div class="nav-actions"><a href="'+urlFor(en)+'">'+l(en,'پنل خریداران','Buyer workspace')+'</a><a class="lang" href="'+urlFor(!en)+'">'+l(en,'EN','فارسی')+'</a></div></div></header><main class="buyer">'+body+'</main></body></html>',{status,headers:h});
const login=(en,message='',status=200,ip='')=>page(en,'<article><h1>'+l(en,'ورود خریداران و مشتریان','Buyer and client sign-in')+'</h1><p>'+l(en,'پس از ثبت درخواست همکاری و تأیید هویت، کلید اختصاصی را از مدیر دیبامدیا دریافت کنید.','After submitting an enquiry and identity verification, receive your private access key from Diba Media.')+'</p>'+(message?'<p>'+esc(message)+'</p>':'')+'<form method="post" action="'+action(en,'login')+'">'+hidden('ip',ip)+'<label>'+l(en,'کلید اختصاصی','Private access key')+'<input type="password" name="key" minlength="64" maxlength="64" autocomplete="current-password" dir="ltr" required></label><button class="btn">'+l(en,'ورود','Sign in')+'</button></form><p><a href="'+(en?'/en/':'/')+'visitors/buyer/">'+l(en,'ثبت درخواست اولیه','Submit an initial enquiry')+'</a></p></article>',status);
async function identity(request,db){
 const cs=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(name+'='));
 if(cs.length!==1||new URL(request.url).protocol!=='https:')return null;
 const token=cs[0].slice(name.length+1);if(!validKey(token))return null;
 const session=await hash('buyer-session:'+token);
 const r=await db.prepare('SELECT a.inquiry_id,i.name,i.organization FROM buyer_accounts a JOIN inquiries i ON i.id=a.inquiry_id WHERE a.enabled=1 AND a.session_hash=? AND a.expires>?').bind(session,now()).first();
 return r?{...r,session,csrf:await hash('buyer-csrf:'+token)}:null;
}
export async function buyerAccess(db,data,actor){
 const id=data.id;if(!recordId(id)||data.confirm!=='yes'||!['issue','revoke'].includes(data.action))throw new TypeError('Invalid access');
 if(data.action==='revoke'){
  const r=await db.batch([db.prepare('UPDATE buyer_accounts SET enabled=0,session_hash=NULL,expires=0,updated_at=CURRENT_TIMESTAMP WHERE inquiry_id=?').bind(id),db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'buyer_revoke',inquiry_id FROM buyer_accounts WHERE inquiry_id=? AND changes()=1").bind(actor.email,id)]);return {saved:r[0].meta.changes===1};
 }
 const key=random(),digest=await hash('buyer-credential:'+key);
 const r=await db.batch([db.prepare("INSERT INTO buyer_accounts(inquiry_id,credential_hash,enabled) SELECT id,?,1 FROM inquiries WHERE id=? AND NOT EXISTS(SELECT 1 FROM buyer_requests WHERE inquiry_id=?) ON CONFLICT(inquiry_id) DO UPDATE SET credential_hash=excluded.credential_hash,enabled=1,session_hash=NULL,expires=0,updated_at=CURRENT_TIMESTAMP").bind(digest,id,id),db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'buyer_issue',inquiry_id FROM buyer_accounts WHERE inquiry_id=? AND changes()=1").bind(actor.email,id)]);
 return {saved:r[0].meta.changes===1,key};
}
const guard="EXISTS(SELECT 1 FROM buyer_accounts WHERE inquiry_id=? AND enabled=1 AND session_hash=? AND expires>?)";
const guardArgs=a=>[a.inquiry_id,a.session,now()];
const categoryAsset={animation:'animation',film:'animation',game:'game',publishing:'publishing',character:'character',merchandise:'product',other:'other'};
async function submit(db,a,data,en){
 const target=data.ip_id||'',desc=data.description?.trim();
 if(data.confirm!=='yes'||!desc||desc.length<12||desc.length>3500||!Object.hasOwn(assets,data.asset)||!Object.hasOwn(markets,data.market)||!Object.hasOwn(services,data.service)||target&&!recordId(target))throw new TypeError('Invalid request');
 const ip=target?await db.prepare("SELECT id,slug,title_fa,title_en,category FROM ip_catalog WHERE id=? AND status='published'").bind(target).first():null;
 if(target&&!ip)return false;
 const id=crypto.randomUUID(),asset=ip?categoryAsset[ip.category]:data.asset,title=ip?(en?ip.title_en:ip.title_fa):'';
 const body='[نوع مراجعه‌کننده: خریدار محتوا]\n'+(ip?'[IP: '+ip.slug+' — '+title+']\n':'')+desc;
 const checks=target?" AND EXISTS(SELECT 1 FROM ip_catalog WHERE id=? AND status='published')":"";
 const result=await db.batch([
  db.prepare("INSERT INTO inquiries(id,locale,name,organization,email,phone,asset,market,service,rights,description) SELECT ?,?,name,organization,email,phone,?,?,?,'unclear',? FROM inquiries WHERE id=? AND "+guard+" AND (SELECT COUNT(*) FROM buyer_requests WHERE account_id=? AND created_at>=datetime('now','-1 day'))<10 AND (SELECT COUNT(*) FROM buyer_requests r JOIN inquiries i ON i.id=r.inquiry_id WHERE r.account_id=? AND i.status IN ('new','review','qualified','negotiation'))<20"+checks).bind(id,en?'en':'fa',asset,data.market,data.service,body,a.inquiry_id,...guardArgs(a),a.inquiry_id,a.inquiry_id,...(target?[target]:[])),
  db.prepare("INSERT INTO buyer_requests(inquiry_id,account_id,ip_id,title_snapshot) SELECT id,?,?,? FROM inquiries WHERE id=?").bind(a.inquiry_id,target||null,title,id),
  db.prepare("INSERT INTO inquiry_events(inquiry_id,status,actor) SELECT id,'new','buyer-portal' FROM inquiries WHERE id=?").bind(id)
 ]);
 return result[0].meta.changes===1;
}
async function favorite(db,a,data){
 if(!recordId(data.ip_id)||!['save','remove'].includes(data.action))throw new TypeError('Invalid favorite');
 if(data.action==='remove'){await db.prepare('DELETE FROM buyer_favorites WHERE account_id=? AND ip_id=? AND '+guard).bind(a.inquiry_id,data.ip_id,...guardArgs(a)).run();return true;}
 const result=await db.prepare("INSERT INTO buyer_favorites(account_id,ip_id) SELECT ?,id FROM ip_catalog WHERE id=? AND status='published' AND "+guard+" AND (SELECT count(*) FROM buyer_favorites WHERE account_id=?)<100 ON CONFLICT DO NOTHING").bind(a.inquiry_id,data.ip_id,...guardArgs(a),a.inquiry_id).run();
 return result.meta.changes===1||!!await db.prepare("SELECT f.ip_id FROM buyer_favorites f JOIN ip_catalog i ON i.id=f.ip_id WHERE f.account_id=? AND f.ip_id=? AND i.status='published'").bind(a.inquiry_id,data.ip_id).first();
}
const statusEn={new:'Received',review:'Under review',qualified:'Qualified for follow-up',negotiation:'In negotiation',closed:'Closed',declined:'Not proceeding'};
const select=(name,opts,current)=>'<select name="'+name+'">'+Object.entries(opts).map(([k,v])=>'<option value="'+k+'"'+(current===k?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
const cols='i.id,i.slug,i.title_fa,i.title_en,i.category,i.markets AS market,i.cooperation,i.readiness,i.poster_media_id';
async function home(db,a,en,params){
 const titleKey=en?'title_en':'title_fa';
 const {results:requests}=await db.prepare("SELECT i.id,i.asset,i.market,i.service,i.status,i.created_at,i.description,'' AS title_snapshot,'' AS public_note FROM inquiries i WHERE i.id=? UNION ALL SELECT i.id,i.asset,i.market,i.service,i.status,i.created_at,i.description,r.title_snapshot,r.public_note FROM buyer_requests r JOIN inquiries i ON i.id=r.inquiry_id WHERE r.account_id=? ORDER BY created_at DESC LIMIT 100").bind(a.inquiry_id,a.inquiry_id).all();
 const need=requests.find(x=>['new','review','qualified','negotiation'].includes(x.status));
 const saved=await db.prepare("SELECT "+cols+" FROM buyer_favorites f JOIN ip_catalog i ON i.id=f.ip_id WHERE f.account_id=? AND i.status='published' ORDER BY f.created_at DESC LIMIT 100").bind(a.inquiry_id).all();
 const ids=new Set(saved.results.map(x=>x.id));
 const q=(params.get('q')||'').trim(),pn=Number(params.get('page')||1);
 if(q.length>120||!Number.isInteger(pn)||pn<1||pn>10000)throw new TypeError('Invalid filters');
 const {results:browse}=await db.prepare("SELECT "+cols+" FROM ip_catalog i WHERE i.status='published' AND (instr(lower(i.title_fa),lower(?))>0 OR instr(lower(i.title_en),lower(?))>0) ORDER BY i.updated_at DESC,i.id LIMIT 25 OFFSET ?").bind(q,q,(pn-1)*24).all();
 const chosen=params.get('ip')||'';if(chosen&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(chosen))throw new TypeError('Invalid selection');
 const ip=chosen?await db.prepare("SELECT "+cols+" FROM ip_catalog i WHERE i.slug=? AND i.status='published'").bind(chosen).first():null;
 let recommendations=[],limited=false;
 if(need){const {results}=await db.prepare("SELECT "+cols+" FROM ip_catalog i WHERE i.status='published' ORDER BY i.id LIMIT 501").all();limited=results.length>500;recommendations=results.slice(0,500).map(x=>scoreMatch(need,{...x,title:x[titleKey]},'ip')).filter(Boolean).sort((x,y)=>y.score-x.score||x.id.localeCompare(y.id)).slice(0,12);}
 const favform=x=>'<form method="post" action="'+action(en,'favorite')+'">'+hidden('csrf',a.csrf)+hidden('ip_id',x.id)+hidden('action',ids.has(x.id)?'remove':'save')+'<button class="btn secondary">'+(ids.has(x.id)?l(en,'حذف از علاقه‌مندی','Remove from shortlist'):l(en,'ذخیره اثر','Save title'))+'</button></form>';
 const card=x=>'<article>'+(x.poster_media_id?'<img src="/media/'+esc(x.poster_media_id)+'" alt="'+esc(x[titleKey])+'" loading="lazy">':'')+'<h3><a href="'+(en?'/en/':'/')+'catalog/'+esc(x.slug)+'/">'+esc(x[titleKey])+'</a></h3>'+(x.score!==undefined?'<p>'+l(en,'امتیاز تطبیق اولیه: ','Preliminary match: ')+x.score+'/100</p>':'')+'<a class="btn" href="'+esc(urlFor(en,{ip:x.slug}))+'#request">'+l(en,'درخواست مذاکره','Request negotiation')+'</a>'+favform(x)+'</article>';
 const grid=xs=>xs.length?'<div class="buyer-grid">'+xs.map(card).join('')+'</div>':'<p>'+l(en,'هنوز موردی وجود ندارد.','No items available yet.')+'</p>';
 const status=params.has('done')?'<p>'+l(en,'تغییرات ثبت شد.','Your changes were saved.')+'</p>':'';
 return '<h1>'+esc(a.organization||a.name)+'</h1><p>'+l(en,'فضای اختصاصی خرید و تجاری‌سازی','Your private acquisition and commercialization workspace')+'</p>'+status+'<div class="tabs"><a class="btn secondary" href="#request">'+l(en,'نیاز جدید','New request')+'</a><a class="btn secondary" href="#shortlist">'+l(en,'علاقه‌مندی‌ها','Shortlist')+'</a><a class="btn secondary" href="#recommendations">'+l(en,'پیشنهادها','Recommendations')+'</a><a class="btn secondary" href="#tracking">'+l(en,'پیگیری','Tracking')+'</a><form method="post" action="'+action(en,'logout')+'">'+hidden('csrf',a.csrf)+'<button class="btn secondary">'+l(en,'خروج','Sign out')+'</button></form></div><article id="request"><h2>'+l(en,'ثبت نیاز یا درخواست مذاکره','New commercial need or negotiation request')+'</h2>'+(ip?'<p>'+l(en,'اثر انتخاب‌شده: ','Selected title: ')+esc(ip[titleKey])+' · <a href="'+urlFor(en)+'#request">'+l(en,'حذف انتخاب','Clear selection')+'</a></p>':'')+(chosen&&!ip?'<p>'+l(en,'اثر انتخاب‌شده در دسترس نیست.','The selected title is unavailable.')+'</p>':'')+'<form method="post" action="'+action(en,'request')+'">'+hidden('csrf',a.csrf)+hidden('ip_id',ip?.id||'')+'<div class="buyer-grid"><label>'+l(en,'نوع دارایی','Asset type')+select('asset',en?assetsEn:assets,ip?categoryAsset[ip.category]:need?.asset)+'</label><label>'+l(en,'بازار هدف','Target market')+select('market',en?marketEn:markets,need?.market)+'</label><label>'+l(en,'نوع همکاری','Business service')+select('service',en?servicesEn:services,ip?'license':need?.service)+'</label></div><label>'+l(en,'شرح نیاز، قلمرو حقوق، زبان، مخاطب و شرایط پیشنهادی','Describe your needs, territory, language, audience and proposed terms')+'<textarea name="description" maxlength="3500" minlength="12" required></textarea></label><label><input type="checkbox" name="confirm" value="yes" required> '+l(en,'ارسال این اطلاعات به مدیر دیبامدیا را تأیید می‌کنم.','I agree to share this request with Diba Media administrators.')+'</label><button class="btn">'+l(en,'ثبت درخواست','Submit request')+'</button></form></article><section id="recommendations"><h2>'+l(en,'پیشنهادهای اولیه','Preliminary recommendations')+'</h2><p>'+l(en,'بر اساس آخرین نیاز باز و داده‌های عمومی؛ نه تضمین حقوق یا موجودی.','Based on your latest open request and public metadata; not a guarantee of rights or availability.')+(limited?l(en,' بررسی محدود به ۵۰۰ اثر است.',' Review limited to 500 titles.'):'')+'</p>'+grid(recommendations)+'</section><section id="shortlist"><h2>'+l(en,'آثار ذخیره‌شده','Saved titles')+'</h2>'+grid(saved.results)+'</section><article><h2>'+l(en,'مرور کاتالوگ','Browse catalogue')+'</h2><form method="get" action="/buyer/">'+hidden('lang',en?'en':'fa')+'<label>'+l(en,'جست‌وجوی عنوان','Search titles')+'<input name="q" maxlength="120" value="'+esc(q)+'"></label><button class="btn">'+l(en,'جست‌وجو','Search')+'</button></form>'+grid(browse.slice(0,24))+'<p>'+(pn>1?'<a href="'+esc(urlFor(en,{q,page:String(pn-1)}))+'">'+l(en,'قبلی','Previous')+'</a> ':'')+(browse.length>24?'<a href="'+esc(urlFor(en,{q,page:String(pn+1)}))+'">'+l(en,'بعدی','Next')+'</a>':'')+'</p></article><article id="tracking"><h2>'+l(en,'پیگیری درخواست‌ها','Track requests')+'</h2>'+requests.map(r=>'<div><h3>'+esc(r.title_snapshot||l(en,'درخواست تجاری','Business enquiry'))+' — '+esc((en?statusEn:stages)[r.status])+'</h3><small dir="ltr">'+esc(r.created_at)+' · '+esc(r.id)+'</small><p>'+esc(r.description.replace(/^\[نوع مراجعه‌کننده: [^\]]+\]\n/,''))+'</p>'+(r.public_note?'<p><b>'+l(en,'بازخورد مدیر: ','Administrator feedback: ')+'</b>'+esc(r.public_note)+'</p>':'')+'</div><hr>').join('')+'<p>'+l(en,'ثبت درخواست یا مذاکره به معنی معامله قطعی نیست.','An enquiry or negotiation does not constitute a completed deal.')+'</p></article>';
}
export async function buyer(request,env){
 const u=new URL(request.url),en=u.searchParams.get('lang')==='en',path=u.pathname,db=env.CMS_DB;
 if(!configured(env))return page(en,'<h1>'+l(en,'موقتاً در دسترس نیست','Temporarily unavailable')+'</h1>',503);
 try{
  if(path==='/buyer/login'&&request.method==='POST'){
   const d=await boundedForm(request,1024);const ip=typeof d.ip==='string'&&d.ip.length<=100&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.ip)?d.ip:'';if(!validKey(d.key))return login(en,l(en,'کلید نامعتبر است','Invalid access key'),403);
   const token=random(),r=await db.prepare('UPDATE buyer_accounts SET session_hash=?,expires=? WHERE credential_hash=? AND enabled=1').bind(await hash('buyer-session:'+token),now()+ttl,await hash('buyer-credential:'+d.key)).run();
   return r.meta.changes===1?redirect(en,{'Set-Cookie':cookie(token,ttl)},ip?{ip}:{}):login(en,l(en,'کلید نامعتبر است','Invalid access key'),403);
  }
  const a=await identity(request,db);if(!a)return request.method==='GET'?login(en,'',200,(/^[a-z0-9-]{1,100}$/.test(u.searchParams.get('ip')||'')?u.searchParams.get('ip'):'')):page(en,'<h1>'+l(en,'ورود لازم است','Sign in required')+'</h1>',403);
  if(request.method==='POST'){
   const d=await boundedForm(request,50000);if(!await validCsrf(request,env,a,d.csrf))return page(en,'<h1>'+l(en,'درخواست نامعتبر','Invalid request')+'</h1>',403);
   if(path==='/buyer/logout'){await db.prepare('UPDATE buyer_accounts SET session_hash=NULL,expires=0 WHERE inquiry_id=? AND session_hash=?').bind(a.inquiry_id,a.session).run();return redirect(en,{'Set-Cookie':cookie('',0)});}
   const saved=path==='/buyer/request'?await submit(db,a,d,en):path==='/buyer/favorite'?await favorite(db,a,d):null;
   return saved?redirect(en,{}, {done:'1'}):page(en,'<h1>'+l(en,'ثبت انجام نشد','Not saved')+'</h1><p>'+l(en,'اثر در دسترس نیست یا سقف ثبت تکمیل شده است.','The title is unavailable or the request limit has been reached.')+'</p><a href="'+urlFor(en)+'">'+l(en,'بازگشت','Return')+'</a>',saved===null?404:409);
  }
  if(request.method!=='GET'||!['/buyer','/buyer/'].includes(path))return page(en,'<h1>404</h1>',404);
  return page(en,await home(db,a,en,u.searchParams));
 }catch(e){return page(en,'<h1>'+l(en,'درخواست انجام نشد','Request could not be completed')+'</h1><a href="'+urlFor(en)+'">'+l(en,'بازگشت','Return')+'</a>',e instanceof TypeError?400:503);}
}
export async function buyerNote(db,data,actor){
 if(!recordId(data.id)||!/^\d+$/.test(data.revision||'')||!Number.isSafeInteger(Number(data.revision))||typeof data.note!=='string'||data.note.length>1000||data.confirm!=='yes')throw new TypeError('Invalid note');
 const r=await db.batch([db.prepare('UPDATE buyer_requests SET public_note=?,note_revision=note_revision+1 WHERE inquiry_id=? AND note_revision=?').bind(data.note.trim(),data.id,Number(data.revision)),db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'buyer_feedback',inquiry_id FROM buyer_requests WHERE inquiry_id=? AND changes()=1").bind(actor.email,data.id)]);return r[0].meta.changes===1;
}
export async function buyerAdmin(db,actor,params){
 const q=(params.get('q')||'').trim(),pn=Number(params.get('page')||1);
 if(q.length>120||!Number.isInteger(pn)||pn<1||pn>10000)throw new TypeError('Invalid search');
 const {results}=await db.prepare("SELECT i.id,i.name,i.organization,i.email,i.status,a.enabled FROM inquiries i LEFT JOIN buyer_accounts a ON a.inquiry_id=i.id WHERE NOT EXISTS(SELECT 1 FROM buyer_requests r WHERE r.inquiry_id=i.id) AND (instr(lower(i.name),lower(?))>0 OR instr(lower(i.organization),lower(?))>0 OR instr(lower(i.email),lower(?))>0) ORDER BY a.enabled DESC,i.created_at DESC LIMIT 31 OFFSET ?").bind(q,q,q,(pn-1)*30).all();
 const {results:requests}=await db.prepare('SELECT r.inquiry_id,r.title_snapshot,r.public_note,r.note_revision,i.organization,i.name,i.status FROM buyer_requests r JOIN inquiries i ON i.id=r.inquiry_id ORDER BY r.created_at DESC LIMIT 100').all();
 return '<div class="titlebar"><h1>مدیریت خریداران</h1><a class="btn secondary" href="/buyer/">پورتال خریداران</a></div><article><h2>دسترسی مشتریان</h2><p>پس از احراز هویت متقاضی از پرونده واقعی، کلید را صادر و فقط از مسیر امن به او تحویل دهید. تعویض کلید، نشست قبلی را باطل می‌کند.</p><form method="get"><label>جست‌وجوی متقاضی<input name="q" value="'+esc(q)+'" maxlength="120"></label><button>جست‌وجو</button></form>'+(results.length?results.slice(0,30).map(r=>'<div class="panel" style="margin:12px 0"><a href="/admin/inquiries?id='+esc(r.id)+'"><b>'+esc(r.organization||r.name)+'</b></a><p>'+esc(r.email)+' · '+esc(stages[r.status])+' · '+(r.enabled?'دسترسی صادرشده':'بدون دسترسی فعال')+'</p><form method="post" action="/admin/buyers/access">'+hidden('csrf',actor.csrf)+hidden('id',r.id)+'<label><input type="checkbox" name="confirm" value="yes" required> هویت و اختیار مشتری را بررسی کردم.</label><p><button name="action" value="issue">صدور / تعویض کلید</button> '+(r.enabled?'<button class="secondary" name="action" value="revoke">لغو دسترسی</button>':'')+'</p></form></div>').join(''):'<p>متقاضی واقعی ثبت نشده است.</p>')+'<p>'+(pn>1?'<a href="/admin/buyers?'+esc(new URLSearchParams({q,page:String(pn-1)}).toString())+'">قبلی</a> ':'')+(results.length>30?'<a href="/admin/buyers?'+esc(new URLSearchParams({q,page:String(pn+1)}).toString())+'">بعدی</a>':'')+'</p></article><article><h2>درخواست‌های پورتال</h2>'+(requests.length?requests.map(r=>'<div class="panel" style="margin:12px 0"><h3><a href="/admin/inquiries?id='+esc(r.inquiry_id)+'">'+esc(r.organization||r.name)+' · '+esc(r.title_snapshot||'نیاز تجاری')+'</a></h3><p>'+esc(stages[r.status])+'</p><form method="post" action="/admin/buyers/feedback">'+hidden('csrf',actor.csrf)+hidden('id',r.inquiry_id)+hidden('revision',r.note_revision)+'<label>بازخورد قابل مشاهده برای مشتری<textarea name="note" maxlength="1000">'+esc(r.public_note)+'</textarea></label><label><input type="checkbox" name="confirm" value="yes" required> اجازه نمایش این بازخورد به مشتری را تأیید می‌کنم.</label><button>ثبت بازخورد</button></form></div>').join(''):'<p>هنوز درخواستی از پورتال ثبت نشده است.</p>')+'</article>';
}
