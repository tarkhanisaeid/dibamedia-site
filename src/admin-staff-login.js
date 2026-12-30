// Staged login controller and view. Do not expose a route until staff RBAC,
// trusted Cloudflare ingress, secret configuration and Worker/D1 tests pass.
import {loginStaff} from './admin-staff-auth.js';
import {permittedRoute} from './admin-permissions.js';
const HEX=/^[0-9a-f]{64}$/;
const WINDOW=300, LIMIT=10;
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
async function bucketDigest(secret,ip,bucket){
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(secret.match(/../g),v=>parseInt(v,16)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',key,encoder.encode('staff-login:v1\n'+ip+'\n'+bucket)));
}
// CF-Connecting-IP must originate from trusted Cloudflare ingress, never
// from direct user-controlled forwarding or a same-zone Worker subrequest.
export async function attemptStaffLogin(db,request,secret,email,key){
 const url=new URL(request.url);
 if(url.protocol!=='https:'||request.method!=='POST'||request.headers.get('Origin')!==url.origin)return {status:403};
 const ip=request.headers.get('CF-Connecting-IP')||'';
 if(typeof secret!=='string'||!HEX.test(secret)||!ip||ip.length>45||!/^[0-9a-fA-F:.]+$/.test(ip))return {status:503};
 const now=Math.floor(Date.now()/1000),bucket=Math.floor(now/WINDOW),end=(bucket+1)*WINDOW;
 const digest=await bucketDigest(secret,ip,bucket);
 // Reserve before attempting authentication. The atomic UPSERT cannot
 // grant more than LIMIT attempts in the same bucket, even concurrently.
 // Bounded expiry cleanup does not touch current buckets.
 try{
  const reserved=await db.prepare("INSERT INTO admin_staff_login_limits(bucket_key,expires_at,attempts) VALUES(?,?,1) ON CONFLICT(bucket_key) DO UPDATE SET attempts=attempts+1 WHERE attempts<? RETURNING attempts").bind(digest,end,LIMIT).first();
  await db.prepare("DELETE FROM admin_staff_login_limits WHERE bucket_key IN (SELECT bucket_key FROM admin_staff_login_limits WHERE expires_at<=? ORDER BY expires_at LIMIT 100)").bind(now).run();
  if(!reserved)return {status:429,retryAfter:Math.max(1,end-now)};
  const result=await loginStaff(db,request,email,key,secret);
  return result?{status:303,setCookie:result.setCookie}:{status:403};
 }catch{return {status:503};}
}

// Template only: this form is not served until the controller is integrated.
export function staffLoginView({includeAdminLink=true}={}){
 return '<article class="login" dir="rtl" lang="fa"><h1>دیبامدیا | ورود کارکنان</h1><form method="post" action="/staff/login"><label>ایمیل سازمانی<input type="email" name="email" autocomplete="username" maxlength="254" required></label><label>رمز عبور<input type="password" dir="ltr" name="key" autocomplete="current-password" minlength="12" maxlength="128" required></label><button>ورود به محیط کار</button></form><p><a href="/staff/forgot">رمز عبور را فراموش کرده‌ام</a></p>'+(includeAdminLink?'<a href="/admin/login">ورود مدیر</a>':'')+'</article>';
}
const links=[['/admin/tasks','وظایف'],['/admin/inquiries','درخواست‌ها'],['/admin/catalog','کاتالوگ'],['/admin/content','محتوا'],['/admin/history','تاریخچه'],['/admin/media','رسانه']];
export function staffWorkspaceLinks(actor){
 if(!actor||actor.role==='admin')return [];
 return links.filter(([path])=>permittedRoute(actor,path,'GET')).map(([path,label])=>({path,label}));
}

