import {passwordDigest} from './admin-staff-auth.js';
const HEX=/^[a-f0-9]{64}$/;
const emailOK=x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export async function staffRecovery(request,env,ui){
 const {response,message,redirect,readForm}=ui;
 const url=new URL(request.url);
 const form=(error='',status=200)=>response('<article class="login"><h1>بازیابی رمز عبور</h1><p>کد یک‌بارمصرف دریافتی از مدیر سامانه یا ایمیل بازیابی را وارد کنید. اگر کدی ندارید، از مدیر سامانه درخواست کنید. ارسال خودکار ایمیل هنوز فعال نیست.</p>'+ (error?'<p role="alert">'+error+'</p>':'')+'<form method="post" action="/staff/forgot"><label>ایمیل ورود جدید<input type="email" name="email" required maxlength="254" autocomplete="username" dir="ltr"></label><label>کد بازیابی<input type="password" name="code" required minlength="64" maxlength="64" autocomplete="off" dir="ltr"></label><label>رمز جدید (حداقل ۱۲ نویسه)<input type="password" name="password" required minlength="12" maxlength="128" autocomplete="new-password" dir="ltr"></label><label>تکرار رمز جدید<input type="password" name="confirm" required minlength="12" maxlength="128" autocomplete="new-password" dir="ltr"></label><button>تعیین رمز جدید</button></form><a href="/staff/login">بازگشت به ورود</a></article>',status,{'Referrer-Policy':'same-origin'});
 if(request.method==='GET')return form();
 if(request.method!=='POST')return message('روش نامعتبر',405,{Allow:'GET, POST'});
 if(request.headers.get('Origin')!==url.origin||env.STAFF_PILOT_REAL_ACCOUNTS!=='1'||env.CMS_DB)return form('درخواست نامعتبر است.',403);
 try{
  const d=await readForm(request,['email','code','password','confirm'],4096);
  d.code=d.code.trim().toLowerCase();
  const g=JSON.parse(env.STAFF_RECOVERY_GRANT||'null');
  if(!g||!HEX.test(g.digest)||!Number.isSafeInteger(g.revision)||!Number.isFinite(g.expires)||g.expires<=Date.now()||!emailOK(g.email)||!emailOK(g.oldEmail)||!HEX.test(d.code)||d.email.trim().toLowerCase()!==g.email)return form('اطلاعات بازیابی نامعتبر یا منقضی است.',403);
  const digest=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(d.code)));
  if(digest!==g.digest)return form('اطلاعات بازیابی نامعتبر یا منقضی است.',403);
  if(d.password!==d.confirm||d.password.length<12||d.password.length>128)return form('رمز و تکرار آن باید یکسان و حداقل ۱۲ نویسه باشند.',400);
  const db=env.STAFF_PREVIEW_DB;
  const verifier=await passwordDigest(d.password,env.STAFF_RATE_KEY);
  const audit=crypto.randomUUID();
  const marker='EXISTS (SELECT 1 FROM admin_staff_audit WHERE id=? AND target_id=?)';
  const result=await db.batch([
   db.prepare("INSERT INTO admin_staff_audit(id,actor_id,action,target_id) SELECT ?,'recovery_grant','recover_password',id FROM admin_staff WHERE id=? AND email=? COLLATE NOCASE AND revision=? AND status='active' AND NOT EXISTS (SELECT 1 FROM staging_archived_staff WHERE staff_id=admin_staff.id) AND NOT EXISTS (SELECT 1 FROM admin_staff other WHERE other.email=? COLLATE NOCASE AND other.id<>admin_staff.id)").bind(audit,g.id,g.oldEmail,g.revision,g.email),
   db.prepare("UPDATE admin_staff SET email=?,credential_digest=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND "+marker).bind(g.email,verifier,g.id,g.revision,audit,g.id),
   db.prepare("UPDATE admin_staff_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE staff_id=? AND revoked_at IS NULL AND "+marker).bind(g.id,audit,g.id)
  ]);
  if(result[1]?.meta?.changes!==1)return form('اطلاعات بازیابی نامعتبر یا منقضی است.',403);
  return response('<article class="login"><h1>رمز و ایمیل ورود به‌روزرسانی شد</h1><p>کد بازیابی دیگر معتبر نیست. با ایمیل و رمز جدید وارد شوید.</p><a href="/staff/login">ورود به سامانه</a></article>',200,{'Referrer-Policy':'no-referrer'});
 }catch{return form('بازیابی انجام نشد؛ اطلاعات و اعتبار کد را بررسی کنید.',400);}
}
