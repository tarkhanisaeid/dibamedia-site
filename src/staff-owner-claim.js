// One-time staging owner handover, configured by the Cloudflare account owner.
// No permanent alternate login, no production authorization, no raw token stored.
import {startSession,configured,validOrigin} from './auth.js';
export const ownerClaimSchema=[
 "CREATE TABLE IF NOT EXISTS staging_owner_claims (digest TEXT PRIMARY KEY, consumed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
];
const isHex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),b=>b.toString(16).padStart(2,'0')).join('');
export function claimConfig(env,now=Date.now()){
 try{
  const x=JSON.parse(env.STAFF_OWNER_CLAIM||'null');
  if(!x||!isHex(x.digest)||!Number.isSafeInteger(x.expires)||x.expires<=now||x.expires>now+48*3600*1000)return null;
  return x;
 }catch{return null}
}
export async function ownerClaim(request,env,auth,ui){
 const {response,message,readForm,esc}=ui,url=new URL(request.url),config=claimConfig(env);
 if(!config||!configured(auth)||env.CMS_DB||env.STAFF_PREVIEW_ENABLED!=='1'||!env.STAFF_PREVIEW_DB||url.origin!==env.STAFF_PREVIEW_ORIGIN||url.protocol!=='https:'||url.search)return message('صفحه یافت نشد',404);
 const db=env.STAFF_PREVIEW_DB;
 if(request.method==='GET'){
  const claimed=await db.prepare('SELECT 1 AS n FROM staging_owner_claims WHERE digest=?').bind(config.digest).first();
  if(claimed)return message('دعوت یک‌بارمصرف استفاده شده است',410);
  // On form POST, no-referrer can cause browsers to send Origin: null.
  // same-origin preserves the origin check without leaking external referrers.
  return response('<article class="login"><h1>تحویل امن مدیریت دیبامدیا</h1><p>کد یک‌بارمصرف را وارد کنید. کلید فقط یک بار روی این صفحه نمایش داده می‌شود؛ آن را در مدیر رمز خود ذخیره کنید.</p><form method="post" action="/staff/manage/claim"><label>کد تحویل<input name="code" type="password" dir="ltr" minlength="64" maxlength="64" autocomplete="off" required></label><button>دریافت دسترسی مدیریت</button></form></article>',200,{'Referrer-Policy':'same-origin'});
 }
 if(request.method!=='POST')return message('روش نامعتبر',405,{Allow:'GET, POST'});
 if(!validOrigin(request))return message('درخواست نامعتبر',403);
 let data;try{data=await readForm(request,['code']);}catch{return message('درخواست نامعتبر',400);}
 const code=typeof data.code==='string'?data.code.trim().toLowerCase():'';
 if(!isHex(code)||await digest(code)!==config.digest)return message('کد نامعتبر است',403);
 // Recheck expiry immediately before consumption; one atomic write wins even in a race.
 if(config.expires<=Date.now())return message('دعوت منقضی شده است',410);
 const session=await startSession(request,auth,auth.CMS_ADMIN_KEY);
 if(!session)return message('مدیریت در دسترس نیست',503);
 const result=await db.prepare('INSERT OR IGNORE INTO staging_owner_claims(digest) VALUES (?)').bind(config.digest).run();
 if(result.meta.changes!==1)return message('دعوت یک‌بارمصرف استفاده شده است',410);
 return response('<article><h1>دسترسی مدیریت آماده است</h1><p>این کلید دائمی محیط آزمایشی است. آن را در مدیر رمز شخصی ذخیره کنید؛ پس از خروج دوباره با همین کلید وارد شوید. کد تحویل دیگر معتبر نیست.</p><code dir="ltr">'+esc(auth.CMS_ADMIN_KEY)+'</code><p><a href="/staff/manage/project">ورود به داشبورد راهبری</a> · <a href="/staff/manage">مدیریت حساب کارکنان</a></p></article>',200,{'Set-Cookie':session,'Referrer-Policy':'same-origin'});
}
