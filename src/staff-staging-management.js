import {archivedStaff} from './staff-operational.js';
// RC3.16: independent staging account management. Never imported by production.
// Reuse the existing administrator authentication and audited lifecycle functions.
import {configured,identity,startSession,validCsrf,clearSession} from './auth.js';
import {ownerProjectView,addProjectUpdate} from './staff-project.js';
import {ownerClaim} from './staff-owner-claim.js';
import {listStaff,createStaff,activateStaff,disableStaff,rotateStaffKey,resetStaffPassword,changeStaffRole} from './admin-accounts.js';
const base='/staff/manage';
const labels=Object.freeze({commercial_manager:'مدیر تجاری',commercial_operator:'کارشناس تجاری',content_manager:'مدیر محتوا',finance_officer:'کارشناس مالی',viewer:'ناظر'});
const synthetic=email=>typeof email==='string'&&/^[a-z0-9._+-]+@example\.invalid$/.test(email);
const routes=new Map([[base,'GET'],[base+'/login','POST'],[base+'/logout','POST'],[base+'/create','POST'],[base+'/activate','POST'],[base+'/disable','POST'],[base+'/rotate','POST'],[base+'/project','GET'],[base+'/create-password','POST'],[base+'/reset-password','POST'],[base+'/role','POST']]);
export const isManagementPath=path=>path===base||path.startsWith(base+'/');
export async function manageStaging(request,env,ui){
 const {response,message,redirect,readForm,esc}=ui;
 const url=new URL(request.url),path=url.pathname;
 const normalize=x=>typeof x==='string'&&/^[0-9a-fA-F]{64}$/.test(x.trim())?x.trim().toLowerCase():'';
 const auth={CMS_ADMIN_KEY:normalize(env.STAFF_STAGING_ADMIN_KEY)};
 // Random, separate owner password; the permanent signing key stays unchanged.
 const ownerPassword=env.STAFF_OWNER_PASSWORD;
 async function ownerCandidate(candidate){
  if(normalize(candidate))return normalize(candidate);
  if(typeof ownerPassword!=='string'||ownerPassword.length<20||typeof candidate!=='string'||candidate.length>128)return '';
  const enc=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',enc.encode(ownerPassword),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const supplied=await crypto.subtle.importKey('raw',enc.encode(candidate),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const msg=enc.encode('diba-owner-password:v1');
  return await crypto.subtle.verify('HMAC',supplied,await crypto.subtle.sign('HMAC',key,msg),msg)?auth.CMS_ADMIN_KEY:'';
 }
 // No fallback to the live administrator key, rate key or CMS database.
 if(!configured(auth)||auth.CMS_ADMIN_KEY===normalize(env.STAFF_RATE_KEY)||env.CMS_DB||url.search||url.protocol!=='https:'||url.origin!==env.STAFF_PREVIEW_ORIGIN||env.STAFF_PREVIEW_ENABLED!=='1'||!env.STAFF_PREVIEW_DB)return message('صفحه یافت نشد',404);
 if(path===base+'/claim'){try{return await ownerClaim(request,env,auth,ui);}catch{return message('تحویل دسترسی در دسترس نیست',503);}}
 const method=routes.get(path);
 if(!method)return message('صفحه یافت نشد',404);
 if(request.method!==method&&!(path===base+'/project'&&request.method==='POST'))return message('روش نامعتبر',405,{Allow:method});
 if(method==='POST'&&request.headers.get('Origin')!==url.origin)return message('درخواست نامعتبر',403);
 const db=env.STAFF_PREVIEW_DB;
 const realAccounts=env.STAFF_PILOT_REAL_ACCOUNTS==='1';
 const accountEmail=email=>synthetic(email)||(realAccounts&&typeof email==='string'&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
 const login=(error='',status=200)=>response('<article class="login"><h1>مدیریت کاربران دیبامدیا</h1>'+ (error?'<p role="alert">'+esc(error)+'</p>':'')+'<form method="post" action="'+base+'/login"><label>رمز عبور مدیر<input type="password" name="key" required minlength="12" maxlength="128" autocomplete="current-password" dir="ltr"></label><button>ورود مدیر سامانه</button></form><p><a href="/staff/manage/claim">دریافت یک‌بارمصرف کلید مدیر</a></p><p><a href="/staff/login">ورود کارکنان</a></p></article>',status);
 const keyView=key=>response('<h1>کلید حساب</h1><p>کلید فقط همین بار نمایش داده می‌شود. آن را در محل امن نگهداری کنید.</p><article><code dir="ltr">'+esc(key)+'</code></article><a href="'+base+'">بازگشت به مدیریت</a>',200,{'Referrer-Policy':'no-referrer'});
 try{
  if(path===base+'/login'){
   const data=await readForm(request,['key']);
   const session=await startSession(request,auth,await ownerCandidate(data.key));
   return session?redirect(base,{'Set-Cookie':session}):login('کلید ورود نامعتبر است.',403);
  }
  const admin=await identity(request,auth);
  if(!admin||admin.role!=='admin'||admin.email!=='dibamedia-admin')return request.method==='GET'?login():message('دسترسی غیرمجاز',403);
  if(path===base+'/project'){
   if(request.method==='GET')return response(await ownerProjectView(db,admin));
   const data=await readForm(request,['csrf','title','summary','kind','status','evidence','event_date'],8192);
   if(!await validCsrf(request,auth,admin,data.csrf))return message('درخواست نامعتبر',403);
   return await addProjectUpdate(db,admin,data)?redirect(base+'/project'):message('ثبت گزارش نامعتبر است',400);
  }
  if(method==='POST'){
   const action=path.slice(base.length+1);
   const fields=action==='logout'?['csrf']:action==='create'?['csrf','email','display_name','role']:action==='create-password'?['csrf','email','display_name','role','password']:action==='reset-password'?['csrf','id','revision','password']:action==='role'?['csrf','id','revision','role']:action==='rotate'?['csrf','id','revision','confirm_rotate']:['csrf','id','revision'];
   const data=await readForm(request,fields,4096);
   if(!await validCsrf(request,auth,admin,data.csrf))return message('درخواست نامعتبر',403);
   if(action==='logout')return redirect(base,{'Set-Cookie':clearSession()});
   if(action==='create'||action==='create-password'){
    const email=data.email.trim().toLowerCase();
    if(!accountEmail(email)||!Object.hasOwn(labels,data.role))return message('شناسه یا نقش نامعتبر است؛ در حالت آزمون فقط حساب ساختگی مجاز است.',400);
    const created=await createStaff(db,admin,{...data,email},env.STAFF_RATE_KEY);
    if(action==='create-password'){
     const enabled=await activateStaff(db,admin,created.id,1);
     return enabled.changed?redirect(base):message('حساب ساخته شد؛ آن را فعال کنید.',409);
    }
    return keyView(created.key);
   }
   const row=(await listStaff(db,admin)).find(x=>x.id===data.id&&accountEmail(x.email));
   if(!row||await archivedStaff(db,row.id))return message('حساب یافت نشد یا در بایگانی آزمون است',404);
   if(!/^[1-9]\d*$/.test(data.revision)||!Number.isSafeInteger(Number(data.revision))||(action==='rotate'&&data.confirm_rotate!=='yes'))return message('درخواست نامعتبر',400);
   const revision=Number(data.revision);
   const operation={activate:activateStaff,disable:disableStaff,rotate:rotateStaffKey}[action];
   const result=action==='reset-password'?await resetStaffPassword(db,admin,row.id,revision,data.password,env.STAFF_RATE_KEY):action==='role'?await changeStaffRole(db,admin,row.id,revision,data.role):await operation(db,admin,row.id,revision);
   if(!result.changed)return message('تداخل نسخه یا وضعیت نامعتبر',409);
   return result.key?keyView(result.key):redirect(base);
  }
  const hidden='<input type="hidden" name="csrf" value="'+esc(admin.csrf)+'">';
  const all=(await listStaff(db,admin)).filter(x=>accountEmail(x.email));
  const archive=new Set((await db.prepare('SELECT staff_id FROM staging_archived_staff').all()).results.map(x=>x.staff_id));
  const rows=all.filter(x=>!archive.has(x.id));
  const archiveCount=all.length-rows.length;
  const options=(selected='')=>Object.entries(labels).map(([k,v])=>'<option value="'+k+'"'+(selected===k?' selected':'')+'>'+v+'</option>').join('');
  const passwordInput='<label>رمز عبور (حداقل ۱۲ نویسه)<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="128" required dir="ltr"></label>';
  const control=(x,action,label,extra='')=>'<form method="post" action="'+base+'/'+action+'">'+hidden+'<input type="hidden" name="id" value="'+esc(x.id)+'"><input type="hidden" name="revision" value="'+esc(x.revision)+'">'+extra+'<button>'+label+'</button></form>';
  return response('<p><a href="/staff/manage/project">داشبورد راهبری و گزارش عملکرد پروژه</a></p><header><h1>مدیریت کاربران</h1><form method="post" action="'+base+'/logout">'+hidden+'<button>خروج مدیر</button></form></header><p>'+ (realAccounts?'سامانه داخلی دیبامدیا؛ شناسه ورود توسط مدیر ثبت می‌شود و پیام یا کد تأیید ارسال نمی‌شود.':'محیط آزمایشی: از شناسه‌های example.invalid استفاده کنید.') +'</p><p>حساب‌های بایگانی‌شده آزمون: '+archiveCount+' (از عملیات جدا شده‌اند)</p><article><h2>افزودن کاربر</h2><form method="post" action="'+base+'/create-password">'+hidden+'<label>نام<input name="display_name" maxlength="120" required></label><label>ایمیل / شناسه ورود<input type="email" name="email" placeholder="name@example.com" maxlength="254" required></label><label>سطح دسترسی<select name="role">'+options()+'</select></label>'+passwordInput+'<button>ایجاد و فعال‌سازی کاربر</button></form></article>'+rows.map(x=>'<article><h2>'+esc(x.display_name)+'</h2><p>'+esc(x.email)+' · '+esc(labels[x.role]||x.role)+' · '+(x.status==='active'?'فعال':'غیرفعال')+'</p>'+control(x,x.status==='active'?'disable':'activate',x.status==='active'?'غیرفعال‌سازی':'فعال‌سازی')+control(x,'reset-password','بازنشانی رمز',passwordInput)+control(x,'role','تغییر سطح دسترسی','<label>نقش<select name="role">'+options(x.role)+'</select></label>')+'</article>').join(''));

 }catch(e){return e instanceof TypeError?message('درخواست نامعتبر',400):message('عملیات انجام نشد',409);}
}

