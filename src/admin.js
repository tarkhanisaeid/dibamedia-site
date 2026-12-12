import { editorView } from './editor-view.js';
import { historyView } from './history-view.js';
import { identity, configured, startSession, clearSession, validOrigin, validCsrf } from './auth.js';
import { saveDraft } from './draft-repository.js';
import { publishContent, restoreRevision } from './revision-repository.js';
import { sectionSchema } from './content-schema.js';

// Keep same-origin form Origin headers intact; no-referrer makes native form POSTs
// carry Origin: null, which the CSRF guard correctly rejects.
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'Referrer-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const css=':root{color-scheme:dark}body{background:#080a09;color:#eee;font:16px system-ui;max-width:1000px;margin:28px auto;padding:20px;line-height:1.7}h1{color:#12b3a1}h2{color:#c9962a;font-size:1.2rem}a{color:#12b3a1}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px}article{border:1px solid #34413d;padding:20px;border-radius:12px;margin-bottom:16px}strong{font-size:30px;display:block}small{color:#bbb}nav{display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-bottom:20px;border-bottom:1px solid #34413d;padding-bottom:12px}nav form{margin-inline-start:auto}label{display:block}textarea,input{display:block;width:100%;box-sizing:border-box;background:#141b18;color:#eee;border:1px solid #53615b;padding:10px;border-radius:6px;font:inherit}button{border:1px solid #12b3a1;background:#12b3a1;color:#081410;padding:8px 16px;border-radius:6px;font:inherit;cursor:pointer}button.secondary{background:transparent;color:#12b3a1}button:disabled{opacity:.4;cursor:not-allowed}.login{max-width:430px;margin:10vh auto}form{margin-top:12px}.actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.notice{padding:12px;border:1px solid #12b3a1;border-radius:8px}summary{cursor:pointer}';
function page(body,status=200,extra={},user=null){
 const nav=user?'<nav><a href="/admin">داشبورد</a><a href="/admin/content?lang=fa">فارسی</a><a href="/admin/content?lang=en">English</a><a href="/">سایت عمومی</a><form method="post" action="/admin/logout"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><button class="secondary">خروج</button></form></nav>':'';
 return new Response('<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مدیریت دیبامدیا</title><style>'+css+'</style></head><body><main>'+nav+body+'</main></body></html>',{status,headers:{...headers,...extra}});
}
const redirect=(location,extra={})=>new Response(null,{status:303,headers:{...headers,Location:location,...extra}});
const login=(message='',status=200)=>page('<article class="login"><h1>دیبامدیا | ورود مدیر</h1><p>پنل مستقل مدیریت محتوا</p>'+(message?'<p class="notice">'+esc(message)+'</p>':'')+'<form method="post" action="/admin/login"><label>کلید ورود اختصاصی<input type="password" name="key" dir="ltr" autocomplete="current-password" minlength="64" maxlength="64" required></label><p><button>ورود به پنل</button></p></form><a href="/">بازگشت به سایت</a></article>',status);

// Bounded form parser. Accept only same-origin browser submissions with a
// known encoding. Never log the submitted key, CSRF token or draft.
async function form(request,limit=256000){
 if(!validOrigin(request)||!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(request.headers.get('Content-Type')||'')) throw new TypeError('Invalid request');
 const declared=request.headers.get('Content-Length');
 if(declared!==null && (!/^\d+$/.test(declared)||Number(declared)>limit)) throw new TypeError('Request body too large');
 const reader=request.body?.getReader();
 if(!reader) throw new TypeError('Missing form');
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,value='';
 try {
  for(;;){const {done,value:chunk}=await reader.read();if(done)break;size+=chunk.byteLength;if(size>limit){await reader.cancel();throw new TypeError('Request body too large')} value+=decoder.decode(chunk,{stream:true});}
  value+=decoder.decode();
 }finally{reader.releaseLock();}
 const params=new URLSearchParams(value);
 const result=Object.create(null);
 for(const [key,item] of params){if(Object.hasOwn(result,key))throw new TypeError('Duplicate field');result[key]=item;}
 return result;
}
const revisionNumber=s=>{if(typeof s!=='string'||!/^(0|[1-9]\d*)$/.test(s)||!Number.isSafeInteger(Number(s)))throw new TypeError('Invalid revision');return Number(s);};

async function contentWrite(request,env,user,path){
 const data=await form(request);
 if(!await validCsrf(request,env,user,data.csrf)) return page('<h1>درخواست نامعتبر</h1>',403,{},user);
 const schema=sectionSchema.find(s=>s.id===data.section);
 if(!schema||!['fa','en'].includes(data.locale)) throw new TypeError('Invalid section or locale');
 const args={locale:data.locale,section:data.section,revision:revisionNumber(data.revision),actor:user};
 let result;
 if(path==='/admin/save'){
   const value={};
   for(const k of schema.keys){
     if(typeof data[k]!=='string') throw new TypeError('Missing field');
     // Empty means use the existing static copy, not blank public headings.
     if(data[k].trim()) value[k]=data[k];
   }
   result=await saveDraft(env.CMS_DB,{...args,value});
 }else if(path==='/admin/publish') result=await publishContent(env.CMS_DB,args);
 else result=await restoreRevision(env.CMS_DB,{...args,targetRevision:revisionNumber(data.targetRevision)});
 const back='/admin/content?lang='+args.locale+'#'+args.section;
 if(!result.saved) return page('<h1>تداخل نسخه</h1><p>محتوا در این فاصله تغییر کرده است. آخرین نسخه را باز کنید و دوباره تلاش کنید.</p><a href="'+back+'">بازگشت به ویرایشگر</a>',409,{},user);
 return redirect('/admin/content?lang='+args.locale+'&done=1#'+args.section);
}

export async function admin(request,env){
 const url=new URL(request.url),path=url.pathname,method=request.method;
 if(!configured(env)) return page('<h1>پنل هنوز آماده نیست</h1><p>کلید محرمانه مدیر هنوز تنظیم نشده است.</p>',503);
 if(path==='/admin/login'){
   if(method==='GET') return login();
   if(method!=='POST') return page('<h1>روش نامعتبر</h1>',405,{Allow:'GET, POST'});
   try{const data=await form(request,1024);const session=await startSession(request,env,data.key);return session?redirect('/admin',{'Set-Cookie':session}):login('کلید ورود نامعتبر است.',403);}
   catch{return login('درخواست نامعتبر است.',400);}
 }
 const user=await identity(request,env);
 if(!user) return method==='GET'?redirect('/admin/login'):page('<h1>ورود لازم است</h1>',403);
 try{
   if(method==='POST'){
     if(path==='/admin/logout'){
       const data=await form(request,1024);
       if(!await validCsrf(request,env,user,data.csrf)) return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       return redirect('/admin/login',{'Set-Cookie':clearSession()});
     }
     if(['/admin/save','/admin/publish','/admin/restore'].includes(path))return await contentWrite(request,env,user,path);
     return page('<h1>صفحه یافت نشد</h1>',404,{},user);
   }
   if(method!=='GET')return page('<h1>روش نامعتبر</h1>',405,{Allow:'GET, POST'},user);
   if(path==='/admin/history'){
     const locale=url.searchParams.get('lang')||'fa';
     const section=url.searchParams.get('section');
     const before=url.searchParams.has('before')?revisionNumber(url.searchParams.get('before')):Number.MAX_SAFE_INTEGER;
     return page(await historyView(env.CMS_DB,{locale,section,actor:user,before}),200,{},user);
   }
   if(path==='/admin/content'){
     const locale=url.searchParams.get('lang')||'fa';
     if(!['fa','en'].includes(locale))throw new TypeError('Invalid locale');
     const notice=url.searchParams.get('done')==='1'?'<p class="notice">عملیات با موفقیت انجام شد.</p>':'';
     return page(notice+await editorView(env.CMS_DB,locale,user),200,{},user);
   }
   if(path!=='/admin'&&path!=='/admin/') return page('<h1>صفحه یافت نشد</h1>',404,{},user);
   const results=await env.CMS_DB.batch([
     env.CMS_DB.prepare("SELECT COUNT(*) AS n FROM content WHERE locale='fa'"),
     env.CMS_DB.prepare("SELECT COUNT(*) AS n FROM content WHERE locale='en'"),
     env.CMS_DB.prepare("SELECT COUNT(*) AS n FROM media"),
     env.CMS_DB.prepare("SELECT COUNT(*) AS n FROM content WHERE published IS NOT NULL")
   ]);
   const labels=['بخش‌های فارسی','بخش‌های انگلیسی','رسانه‌ها','بخش‌های منتشرشده'];
   return page('<h1>دیبامدیا | پنل مدیریت</h1><p>مدیر اصلی</p><h2>داشبورد محتوا</h2><div class="grid">'+labels.map((label,i)=>'<article>'+label+'<strong>'+esc(results[i].results[0].n)+'</strong></article>').join('')+'</div><h2>مدیریت سایت</h2><p>متن‌ها را برای هر زبان جداگانه ویرایش کنید، پیش‌نویس بگیرید و سپس منتشر کنید.</p><p><a href="/admin/content?lang=fa">مدیریت محتوای فارسی</a> | <a href="/admin/content?lang=en">مدیریت محتوای انگلیسی</a></p>',200,{},user);
 }catch(error){return page('<h1>عملیات انجام نشد</h1><p>'+ (error instanceof TypeError?'اطلاعات ورودی نامعتبر است.':'خطا در دریافت یا ذخیره اطلاعات؛ دوباره تلاش کنید.')+'</p><a href="/admin">بازگشت به داشبورد</a>',error instanceof TypeError?400:503,{},user);}
}
