import {membershipRules,acceptMembershipRule,rulesPanel} from './membership-acceptance.js';
import {saveEvidence} from './membership-evidence.js';
import {boundedForm,recordId,stages} from './operations.js';
import {configured,validOrigin} from './auth.js';
import {publicCss} from './public-style.js';
import {esc} from './media.js';
const membershipStages={fa:{submitted:'ثبت‌شده',review:'در حال بررسی',needs_revision:'نیازمند تکمیل اطلاعات',approved:'پرونده تأیید شده؛ عضویت هنوز فعال نیست',declined:'درخواست رد شده'},en:{submitted:'Submitted',review:'Under review',needs_revision:'Additional information required',approved:'Application approved; membership not yet active',declined:'Application declined'}};
const enStages={new:'Received',review:'Under review',qualified:'Ready for follow-up',negotiation:'In discussion',closed:'Closed',declined:'Not a fit'};
const copy={
 fa:{title:'پیگیری درخواست همکاری',intro:'برای مشاهده وضعیت درخواست، کد دریافت‌شده پس از ثبت و همان ایمیل ثبت‌شده را وارد کنید.',id:'کد پرونده',email:'ایمیل ثبت‌شده',submit:'مشاهده وضعیت',back:'بازگشت به دیبامدیا',stage:'وضعیت درخواست',updated:'آخرین به‌روزرسانی',missing:'درخواستی با این مشخصات پیدا نشد. کد و ایمیل را دوباره بررسی کنید.',invalid:'کد یا ایمیل معتبر نیست.',limited:'تعداد تلاش‌ها بیش از حد مجاز است. فردا دوباره تلاش کنید.',unavailable:'پیگیری در حال حاضر در دسترس نیست.',note:'این وضعیت مربوط به درخواست اولیه همکاری است، نه تأیید فروش یا قرارداد.'},
 en:{title:'Track your application',intro:'Enter the reference code from your submission and the email address used to apply.',id:'Reference code',email:'Application email',submit:'Check status',back:'Back to Diba Media',stage:'Application status',updated:'Last updated',missing:'No application matches those details. Please check your reference and email.',invalid:'Enter a valid reference and email.',limited:'Too many attempts. Try again tomorrow.',unavailable:'Tracking is temporarily unavailable.',note:'This is the initial application status, not a confirmation of a sale or contract.'}
};
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex,nofollow','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const evidenceStates={fa:{open:'در انتظار مدرک',submitted:'در انتظار بررسی',accepted:'تأیید شده',rejected:'رد شده',withdrawn:'لغو شده'},en:{open:'Awaiting document',submitted:'Awaiting review',accepted:'Accepted',rejected:'Rejected',withdrawn:'Withdrawn'}};
function evidenceList(row,locale){
 if(!row.evidence?.length)return '';
 return '<section class="join-card"><h3>'+(locale==='fa'?'مدارک مورد نیاز':'Required documents')+'</h3>'+row.evidence.map(e=>'<article><h4>'+esc(e.title)+'</h4><p style="white-space:pre-wrap">'+esc(e.instructions)+'</p><p>'+esc(evidenceStates[locale][e.status])+'</p>'+(e.status==='open'&&['review','needs_revision'].includes(row.membership_status)?'<form method="post" enctype="multipart/form-data" action="/track?lang='+locale+'"><input type="hidden" name="reference" value="'+esc(row.reference)+'"><input type="hidden" name="email" value="'+esc(row.email)+'"><input type="hidden" name="request_id" value="'+esc(e.id)+'"><label>'+(locale==='fa'?'کلید موقت':'Temporary key')+'<input type="password" name="key" required minlength="64" maxlength="64" autocomplete="off"></label><label>'+(locale==='fa'?'فایل (حداکثر ۵۱۲ کیلوبایت)':'File (max 512 KiB)')+'<input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png" required></label><button class="btn">'+(locale==='fa'?'ارسال مدرک':'Upload document')+'</button></form>':'')+'</article>').join('')+'</section>';
}
function page(locale,status=200,message='',row=null){
 const t=copy[locale],l=locale==='fa';
 return new Response('<!doctype html><html lang="'+locale+'" dir="'+(l?'rtl':'ltr')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+t.title+' | Diba Media</title><style>'+publicCss+'</style></head><body><main class="result-page"><a class="brand" href="'+(l?'/':'/en/')+'"><img src="/assets/img/mark.png" alt=""><span><strong>'+(l?'دیبامدیا':'Diba Media')+'</strong></span></a><div style="height:24px"></div><h1>'+t.title+'</h1><p>'+t.intro+'</p>'+(row?'<div class="join-card" role="status" style="margin:18px 0"><h2>'+t.stage+': '+esc(row.membership_status?membershipStages[locale][row.membership_status]:(l?stages:enStages)[row.status])+'</h2><p>'+t.updated+': <time>'+esc((row.membership_updated||row.updated_at).slice(0,10))+'</time></p><p>'+(row.membership_status?(l?'این وضعیت پرونده عضویت است و به معنای فعال‌سازی عضویت نیست.':'This is the membership application status, not membership activation.'):t.note)+'</p>'+(row.completion_message?'<h3>'+(l?'درخواست تکمیل اطلاعات دبیرخانه':'Additional information requested')+'</h3><p style="white-space:pre-wrap">'+esc(row.completion_message)+'</p><form method="post" action="/track?lang='+locale+'"><input type="hidden" name="reference" value="'+esc(row.reference)+'"><input type="hidden" name="email" value="'+esc(row.email)+'"><input type="hidden" name="completion_id" value="'+esc(row.completion_id)+'"><label>'+(l?'پاسخ شما':'Your response')+'<textarea name="response" required maxlength="4000"></textarea></label><button class="btn" type="submit">'+(l?'ارسال پاسخ':'Send response')+'</button></form>':'')+(row.response_saved?'<p role="status">'+(l?'پاسخ شما ثبت شد.':'Your response has been saved.')+'</p>':'')+'</div>'+evidenceList(row,locale)+rulesPanel(row,locale):message?'<p role="alert">'+esc(t[message])+'</p>':'')+'<form class="join-card" method="post" action="/track?lang='+locale+'"><div class="field"><label for="reference">'+t.id+'</label><input name="reference" id="reference" type="text" dir="ltr" maxlength="36" required autocomplete="off" spellcheck="false"></div><div class="field"><label for="email">'+t.email+'</label><input name="email" id="email" type="email" dir="ltr" maxlength="254" required autocomplete="email"></div><button class="btn" type="submit">'+t.submit+'</button></form><p><a href="'+(l?'/':'/en/')+'">'+t.back+'</a></p></main></body></html>',{status,headers});
}
async function digest(request,secret,day){
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('dibamedia-tracking-v1:'+day+':'+(request.headers.get('CF-Connecting-IP')||'unknown')))),x=>x.toString(16).padStart(2,'0')).join('');
}
async function evidenceMultipart(request){
 if(!validOrigin(request))throw new TypeError('Invalid origin');
 const reader=request.body?.getReader();if(!reader)throw new TypeError('Missing body');
 const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>550000){await reader.cancel();throw new TypeError('Too large');}chunks.push(value);}}finally{reader.releaseLock();}
 const data=await new Response(new Blob(chunks),{headers:{'Content-Type':request.headers.get('Content-Type')}}).formData();
 for(const k of data.keys())if(data.getAll(k).length!==1||!['reference','email','request_id','key','file'].includes(k))throw new TypeError('Invalid field');
 for(const k of ['reference','email','request_id','key'])if(typeof data.get(k)!=='string')throw new TypeError('Invalid field');
 return Object.fromEntries(data);
}
export async function tracking(request,env){
 const locale=new URL(request.url).searchParams.get('lang')==='en'?'en':'fa';
 if(request.method==='GET')return page(locale);
 if(request.method!=='POST')return new Response('Method not allowed',{status:405,headers:{...headers,Allow:'GET, POST'}});
 try{
  const upload=/^multipart\/form-data;/i.test(request.headers.get('Content-Type')||'');
  const d=upload?await evidenceMultipart(request):await boundedForm(request,64000),id=d.reference?.trim().toLowerCase(),email=d.email?.trim().toLowerCase();
  if(!recordId(id)||!email||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))return page(locale,400,'invalid');
  if(!configured(env)||!env.CMS_DB)return page(locale,503,'unavailable');
  const db=env.CMS_DB,day=new Date().toISOString().slice(0,10),fp=await digest(request,env.CMS_ADMIN_KEY,day);
  const res=await db.batch([db.prepare("DELETE FROM tracking_rate WHERE day < date('now','-2 day')"),db.prepare("INSERT INTO tracking_rate(day,fingerprint,count) SELECT ?,?,1 WHERE COALESCE((SELECT SUM(count) FROM tracking_rate WHERE day=?),0)<2000 ON CONFLICT(day,fingerprint) DO UPDATE SET count=count+1 WHERE count<12").bind(day,fp,day)]);
  if(res[1].meta.changes!==1)return page(locale,429,'limited');
  const row=await db.prepare('SELECT i.status,i.updated_at,m.status AS membership_status,COALESCE((SELECT MAX(e.created_at) FROM membership_review_events e WHERE e.inquiry_id=i.id),m.created_at) AS membership_updated FROM inquiries i LEFT JOIN membership_applications m ON m.inquiry_id=i.id WHERE i.id=? AND lower(i.email)=?').bind(id,email).first();
  if(!row)return page(locale,404,'missing');
  if(d.accept_rule!==undefined){
   if(upload||!validOrigin(request)||!row?.membership_status||d.accept_rule!=='yes'||!await acceptMembershipRule(db,{id,email,documentId:d.document_id,version:Number(d.document_version),confirm:d.accept_rule}))return page(locale,409,'invalid');
  }
  if(upload){
   if(!row?.membership_status||!await saveEvidence(db,{id,email,requestId:d.request_id,key:d.key},d.file))return page(locale,403,'invalid');
  }
  if(row?.membership_status==='needs_revision'){
   const completion=await db.prepare("SELECT id,message FROM membership_completion_requests WHERE inquiry_id=? AND status='open'").bind(id).first();
   if(d.response!==undefined){
    if(!validOrigin(request)||!completion||d.completion_id!==completion.id||typeof d.response!=='string'||!d.response.trim()||d.response.length>4000)return page(locale,400,'invalid');
    const saved=await db.batch([
     db.prepare("INSERT INTO membership_completion_responses(request_id,response) SELECT c.id,? FROM membership_completion_requests c JOIN membership_applications m ON m.inquiry_id=c.inquiry_id JOIN inquiries i ON i.id=m.inquiry_id WHERE c.id=? AND c.inquiry_id=? AND lower(i.email)=? AND c.status='open' AND m.status='needs_revision'").bind(d.response.trim(),completion.id,id,email),
     db.prepare("UPDATE membership_completion_requests SET status='answered' WHERE id=? AND status='open' AND EXISTS(SELECT 1 FROM membership_completion_responses WHERE request_id=?)").bind(completion.id,completion.id)
    ]);
    if(saved[0].meta.changes!==1)return page(locale,409,'invalid');
    row.response_saved=true;
   }else if(completion){row.completion_message=completion.message;row.completion_id=completion.id;row.reference=id;row.email=email;}
  }
  if(d.response!==undefined&&row?.membership_status!=='needs_revision')return page(locale,409,'invalid');
  if(row?.membership_status){
   const {results}=await db.prepare("SELECT e.id,e.title,e.instructions,e.status FROM membership_evidence_requests e WHERE e.inquiry_id=? AND e.status<>'withdrawn' AND NOT EXISTS(SELECT 1 FROM membership_evidence_revisions v WHERE v.previous_request_id=e.id) ORDER BY created_at DESC LIMIT 50").bind(id).all();
   row.evidence=results;row.reference=id;row.email=email;row.rules=await membershipRules(db,id,locale);
  }
  return row?page(locale,200,'',row):page(locale,404,'missing');
 }catch(e){return page(locale,e instanceof TypeError?400:503,e instanceof TypeError?'invalid':'unavailable');}
}
