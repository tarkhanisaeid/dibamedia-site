import {businessAllowed,businessFields,businessLinks,businessView,businessAction} from './staff-business.js';
// Standalone preview entry point; the production Worker (index.js) does not
// import this file. Never bind this preview to the production CMS database.
import {isManagementPath,manageStaging} from './staff-staging-management.js';
import {attemptStaffLogin,staffLoginView} from './admin-staff-login.js';
import {staffIdentity,logoutStaff,verifyStaffCsrf} from './admin-staff-auth.js';
import {canUseWork,validWorkId,workSummary,listWork,workDetail,assignableOperators,createWork,transitionWork,reassignWork} from './staff-work.js';
import {workListView,workDetailView} from './staff-work-ui.js';
import {canReadRecords,recordsLinks,recordsView,createRecord,transitionRecord,editRecord,recordDetailView,recordDashboard} from './staff-records.js';
import {extensionFields,saveExtension,editObligation,extensionView,previewContent,mediaAllowed,mediaView,boundedMultipart,addMedia,editMedia,mediaBinary} from './staff-extensions.js';
import {staffProjectView,maySeeProject} from './staff-project.js';

// No shared administrator views or raw data rows. The only data read for a
// dashboard are role-specific, explicitly projected, read-only aggregates.
const dashboards=Object.freeze({
 commercial_manager:{title:'مدیر تجاری',description:'نمای کلی کاتالوگ و آمادگی عرضه',cards:[
  ['آثار منتشرشده',"SELECT COUNT(*) n FROM ip_catalog WHERE status='published'"],
  ['آثار منتشرنشده',"SELECT COUNT(*) n FROM ip_catalog WHERE status<>'published'"]
 ]},
 commercial_operator:{title:'کارشناس تجاری',description:'کارتابل شخصی و آمار تجمیعی درخواست‌های آزمایشی',cards:[
  ['درخواست‌های جدید',"SELECT COUNT(*) n FROM inquiries WHERE status='new'"],
  ['درخواست‌های باز',"SELECT COUNT(*) n FROM inquiries WHERE status NOT IN ('closed','declined')"]
 ]},
 content_manager:{title:'مدیر محتوا',description:'خلاصه محتوای سایت و کتابخانه رسانه',cards:[
  ['بخش‌های دارای پیش‌نویس',"SELECT COUNT(*) n FROM content WHERE draft IS NOT NULL"],
  ['بخش‌های منتشرشده',"SELECT COUNT(*) n FROM content WHERE published IS NOT NULL"],
  ['رسانه‌های ثبت‌شده',"SELECT COUNT(*) n FROM media"]
 ]},
 finance_officer:{title:'کارشناس مالی',description:'شمارش ثبت‌های مالی؛ بدون نمایش مبلغ، قرارداد یا مشخصات اشخاص',cards:[
  ['اقساط ثبت‌شده',"SELECT COUNT(*) n FROM crm_contract_installments"],
  ['پرداخت‌های ثبت‌شده',"SELECT COUNT(*) n FROM crm_contract_payments"]
 ]},
 viewer:{title:'ناظر',description:'فقط خلاصه اطلاعات منتشرشده',cards:[
  ['آثار منتشرشده',"SELECT COUNT(*) n FROM ip_catalog WHERE status='published'"],
  ['خبرهای منتشرشده',"SELECT COUNT(*) n FROM site_updates WHERE published IS NOT NULL"]
 ]}
});
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const headers={
 'Content-Type':'text/html; charset=utf-8',
 'Cache-Control':'no-store, private, max-age=0',
 'Pragma':'no-cache',
 'X-Content-Type-Options':'nosniff',
 'X-Frame-Options':'DENY',
 'Referrer-Policy':'same-origin',
 'X-Robots-Tag':'noindex, nofollow, noarchive',
 'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
};
const css='*{box-sizing:border-box}body{margin:0;background:#f4f6f8;color:#172b36;font-family:Tahoma,Arial,sans-serif;line-height:1.8}main{max-width:1000px;margin:auto;padding:28px 20px}header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:1px solid #d7dfe2;padding:12px 0}h1{font-size:1.65rem;margin:12px 0 4px}p{margin:8px 0}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;margin:24px 0}.card,article{background:white;border:1px solid #d7dfe2;border-radius:12px;padding:20px}.value{font-size:2.2rem;font-weight:bold;color:#146e6c;display:block}.login{max-width:460px;margin:40px auto}label{display:block;margin:14px 0}input{display:block;width:100%;padding:10px;border:1px solid #95a4ad;border-radius:6px;font:inherit}button{background:#146e6c;color:white;padding:10px 16px;border:0;border-radius:6px;font:inherit;cursor:pointer}a{color:#146e6c}textarea,select{display:block;width:100%;padding:10px;font:inherit}article+article{margin-top:12px}.work-summary{white-space:pre-wrap}article form{margin:12px 0}small{color:#52636b}';
function response(content,status=200,extra={}){
 return new Response('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>محیط آزمایشی کارکنان دیبامدیا</title><style>'+css+'</style><main>'+content+'</main></html>',{status,headers:{...headers,...extra}});
}
const message=(text,status,extra={})=>response('<h1>'+esc(text)+'</h1>',status,extra);
const redirect=(path,extra={})=>new Response(null,{status:303,headers:{...headers,Location:path,...extra}});
const login=(text='',status=200,extra={})=>response((text?'<p role="alert">'+esc(text)+'</p>':'')+staffLoginView({includeAdminLink:false})+'<p class="login"><a href="/staff/manage">ورود مدیر آزمایشی</a> · <a href="/staff/manage/claim">دریافت یک‌بارمصرف کلید مدیر</a></p>',status,extra);
function sameOrigin(request,url){
 return request.method==='POST'&&request.headers.get('Origin')===url.origin&&url.protocol==='https:';
}
// Read and bound the stream (Content-Length may be absent or misleading).
async function readForm(request,keys,limit=2048){
 if(!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))throw new TypeError('Invalid content type');
 const length=request.headers.get('Content-Length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))throw new TypeError('Invalid body length');
 const reader=request.body?.getReader();
 if(!reader)throw new TypeError('Missing body');
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,value='';
 try{
  for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>limit){await reader.cancel();throw new TypeError('Body too large');}value+=decoder.decode(chunk.value,{stream:true});}
  value+=decoder.decode();
 }finally{reader.releaseLock();}
 const data=Object.create(null);
 for(const [key,val] of new URLSearchParams(value)){
  if(!keys.includes(key)||Object.hasOwn(data,key))throw new TypeError('Unexpected or duplicate field');
  data[key]=val;
 }
 if(Object.keys(data).length!==keys.length)throw new TypeError('Missing field');
 return data;
}
async function dashboard(db,user){
 const spec=Object.hasOwn(dashboards,user.role)?dashboards[user.role]:null;
 if(!spec)return message('دسترسی غیرمجاز',403);
 const cards=[];
 for(const [label,sql] of spec.cards){
  const row=await db.prepare(sql).first();
  if(!Number.isSafeInteger(row?.n)||row.n<0)throw new Error('Invalid aggregate');
  cards.push('<section class="card"><span>'+esc(label)+'</span><strong class="value">'+esc(row.n.toLocaleString('fa-IR'))+'</strong></section>');
 }
 if(canUseWork(user)){
  const counts=await workSummary(db,user);
  if(!counts)throw new Error('Work summary unavailable');
  const labels={assigned:'تخصیص‌یافته',in_progress:'در حال انجام',submitted:'ارسال‌شده برای بررسی',approved:'تأییدشده'};
  cards.push(...Object.entries(counts).map(([stage,n])=>'<section class="card" data-work-stage="'+stage+'"><span>'+labels[stage]+'</span><strong class="value">'+esc(n.toLocaleString('fa-IR'))+'</strong></section>'));
 }
 const scoped=await recordDashboard(db,user)+businessLinks(user)+(mediaAllowed(user)?'<p><a href="/staff/media">کتابخانه و بارگذاری رسانه</a></p>':'');
 const project=await staffProjectView(db,user);
 const publicDocs='<p><a href="https://dibamedia-site.tarkhani-saeid.workers.dev/documents/" rel="noreferrer">اسناد عمومی، راهبرد و شرایط عضویت</a></p>';
 return response('<header><div><strong>دیبامدیا | محیط کار</strong><br><small>'+esc(user.email)+'</small></div><form method="post" action="/staff/logout"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><button>خروج</button></form></header><h1>'+esc(spec.title)+'</h1><p>'+esc(spec.description)+'</p><small>شمارش داده‌های آزمایشی؛ نه آمار سایت اصلی</small><div class="cards">'+cards.join('')+'</div>'+scoped+(canUseWork(user)?'<p><a href="/staff/work">ورود به کارتابل شخصی</a></p>':'') +'<p>'+recordsLinks(user)+'</p>' +publicDocs+project+(maySeeProject(user)?'<p><a href="/staff/project">همه گزارش‌های پروژه</a></p>':'')+'<small>آمار و پرونده‌های مجاز؛ داده‌ها فقط در staging ثبت می‌شوند.</small>');
}
export async function staffPreview(request,env){
 const url=new URL(request.url);
 // Independent database binding, explicit flag and exact HTTPS origin.
 // No fallback to CMS_DB and no production routing.
 if(env.STAFF_PREVIEW_ENABLED!=='1'||!env.STAFF_PREVIEW_DB||url.protocol!=='https:'||env.STAFF_PREVIEW_ORIGIN!==url.origin)return message('صفحه یافت نشد',404);
 const db=env.STAFF_PREVIEW_DB;
 const path=url.pathname,method=request.method;
 // Canonicalize only known read-only entry links. Authentication is still
 // required on the destination; never normalize POSTs or arbitrary queries.
 if(method==='GET'&&(!url.search||url.search==='?utm_source=chatgpt.com')){
  const canonical=path==='/'?'/staff/login':path.replace(/\/$/,'');
  const entries=['/staff/login','/staff/forgot','/staff/media','/staff/crm','/staff/finance','/staff','/staff/work','/staff/project','/staff/manage','/staff/manage/project','/staff/manage/claim',...['members','contracts','catalog','content'].map(k=>'/staff/records/'+k)];
  if(entries.includes(canonical)&&(path!==canonical||url.search))return redirect(canonical);
 }
 if(isManagementPath(path))return manageStaging(request,env,{response,message,redirect,readForm,esc});
 const recordMatch=path.match(/^\/staff\/records\/(members|contracts|catalog|content)(?:\/(create|[0-9a-f-]{36}(?:\/(?:state|edit|details|obligation|preview))?))?$/);
 const businessMatch=path.match(/^\/staff\/(crm|finance)(?:\/(customer|edit_customer|opportunity|edit_opportunity|interaction|handoff|installment|payment))?$/);
 const mediaMatch=path.match(/^\/staff\/media(?:\/(upload|link|edit|[a-f0-9-]{36}))?$/);
 const detailMatch=path.match(/^\/staff\/work\/([0-9a-f-]{36})(?:\/(transition|assign))?$/);
 const workRoute=path==='/staff/work'||path==='/staff/work/create'||(detailMatch&&validWorkId(detailMatch[1]));
 if((!['/staff','/staff/login','/staff/forgot','/staff/logout','/staff/project'].includes(path)&&!workRoute&&!recordMatch&&!mediaMatch&&!businessMatch)||url.search)return message('صفحه یافت نشد',404);
 if(path==='/staff/forgot'){return method==='GET'?response('<article class="login"><h1>بازیابی رمز عبور</h1><p>در این نسخه مدیر سامانه می‌تواند رمز جدید برای شما تعیین کند. از مدیر دیبامدیا درخواست بازنشانی کنید؛ نیازی به ارسال رمز قبلی نیست.</p><p>ارسال خودکار کد هنوز فعال نیست.</p><a href="/staff/login">بازگشت به ورود</a></article>'):message('روش نامعتبر',405,{Allow:'GET'});}
 if(path==='/staff/project'&&method!=='GET')return message('روش نامعتبر',405,{Allow:'GET'});
 if(recordMatch){const action=recordMatch[2];const expected=action&&(action==='create'||(action.includes('/')&&!action.endsWith('/preview')))?'POST':'GET';if(method!==expected)return message('روش نامعتبر',405,{Allow:expected});}
 if(businessMatch){const expected=businessMatch[2]?'POST':'GET';if(method!==expected)return message('روش نامعتبر',405,{Allow:expected});}
 if(mediaMatch){const expected=['upload','link','edit'].includes(mediaMatch[1])?'POST':'GET';if(method!==expected)return message('روش نامعتبر',405,{Allow:expected});}
 if(workRoute){
  const expected=path==='/staff/work/create'||detailMatch?.[2]?'POST':'GET';
  if(method!==expected)return message('روش نامعتبر',405,{Allow:expected});
 }
 if((path==='/staff'&&method!=='GET')||(path==='/staff/logout'&&method!=='POST')||(path==='/staff/login'&&!['GET','POST'].includes(method)))return message('روش نامعتبر',405,{Allow:path==='/staff'?'GET':path==='/staff/logout'?'POST':'GET, POST'});
 if(method==='POST'&&!sameOrigin(request,url))return message('درخواست نامعتبر',403);
 try{
  if(path==='/staff/login'){
   if(method==='GET')return login();
   let data;
   try{data=await readForm(request,['email','key']);}catch{return login('درخواست نامعتبر است.',400);}
   const result=await attemptStaffLogin(db,request,env.STAFF_RATE_KEY,data.email,data.key);
   if(result.status===303)return redirect('/staff',{'Set-Cookie':result.setCookie});
   if(result.status===429)return login('تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.',429,{'Retry-After':String(result.retryAfter)});
   if(result.status===403)return login('ایمیل یا رمز عبور نامعتبر است.',403);
   return login('ورود موقتاً در دسترس نیست.',503);
  }
  const user=await staffIdentity(db,request);
  if(!user)return method==='GET'?redirect('/staff/login'):message('ورود لازم است',403);
  if(!Object.hasOwn(dashboards,user.role))return message('دسترسی غیرمجاز',403);
  if(path==='/staff/logout'){
   let data;
   try{data=await readForm(request,['csrf']);}catch{return message('درخواست نامعتبر',400);}
   const ended=await logoutStaff(db,request,data.csrf);
   return ended?redirect('/staff/login',{'Set-Cookie':ended.setCookie}):message('درخواست نامعتبر',403);
  }
  if(path==='/staff/project')return maySeeProject(user)?response('<p><a href="/staff">بازگشت</a></p>'+await staffProjectView(db,user,100)):message('دسترسی غیرمجاز',403);
  if(businessMatch){
   const [,kind,action]=businessMatch;
   if(!businessAllowed(user,kind))return message('دسترسی غیرمجاز',403);
   if(!action)return response(await businessView(db,user,kind));
   let d;try{d=await readForm(request,['csrf',...businessFields[action]],8192);}catch{return message('درخواست نامعتبر',400);}
   if(!await verifyStaffCsrf(request,d.csrf))return message('درخواست نامعتبر',403);
   return await businessAction(db,user,kind,action,d)?redirect('/staff/'+kind):message('عملیات انجام نشد؛ اطلاعات، سقف مبلغ یا دسترسی را بررسی کنید.',409);
  }
  if(mediaMatch){
   const action=mediaMatch[1];
   if(action&&validWorkId(action)){const file=await mediaBinary(db,user,action);return file||message('رسانه یافت نشد',404);}
   if(!mediaAllowed(user))return message('دسترسی غیرمجاز',403);
   if(!action)return response(await mediaView(db,user));
   let data;try{data=action==='upload'?await boundedMultipart(request):await readForm(request,action==='edit'?['csrf','id','revision','title','alt_fa','alt_en','archived']:['csrf','title','alt_fa','alt_en','url'],8192);}catch{return message('فایل یا فرم نامعتبر است',400);}
   if(!await verifyStaffCsrf(request,data.csrf))return message('درخواست نامعتبر',403);
   return (action==='edit'?await editMedia(db,user,data):await addMedia(db,user,data,action==='upload'))?redirect('/staff/media'):message('رسانه نامعتبر است یا ظرفیت تکمیل شده',409);
  }
  if(recordMatch){
   const kind=recordMatch[1],action=recordMatch[2];
   if(!canReadRecords(user,kind))return message('دسترسی غیرمجاز',403);
   if(!action)return response(await recordsView(db,user,kind));
   if(!action.includes('/')&&action!=='create'){const detail=await recordDetailView(db,user,kind,action);return detail?response(detail+(['content','contracts'].includes(kind)?await extensionView(db,user,kind,action):'')):message('پرونده یافت نشد',404);}
   if(action.endsWith('/preview')){const view=kind==='content'?await previewContent(db,user,action.split('/')[0]):null;return view?response(view):message('پرونده یافت نشد',404);}
   if(action.endsWith('/details')||action.endsWith('/obligation')){
    const isOb=action.endsWith('/obligation'),id=action.split('/')[0];
    if((isOb&&kind!=='contracts')||!Object.hasOwn(extensionFields,kind))return message('صفحه یافت نشد',404);
    let d;try{d=await readForm(request,['csrf','revision',...(isOb?['action','item','title','who','due']:extensionFields[kind])],65536);}catch{return message('درخواست نامعتبر',400);}
    if(!await verifyStaffCsrf(request,d.csrf))return message('درخواست نامعتبر',403);
    const ok=isOb?await editObligation(db,user,id,d):await saveExtension(db,user,kind,id,d);
    return ok?redirect('/staff/records/'+kind+'/'+id):message('عملیات انجام نشد',409);
   }
   const editing=action.endsWith('/edit');
   let data;try{data=await readForm(request,action==='create'?['csrf','title','description']:editing?['csrf','revision','title','description']:['csrf','revision','state'],8192);}catch{return message('درخواست نامعتبر',400);}
   if(!await verifyStaffCsrf(request,data.csrf))return message('درخواست نامعتبر',403);
   const ok=action==='create'?await createRecord(db,user,kind,data):editing?await editRecord(db,user,kind,action.split('/')[0],data):await transitionRecord(db,user,kind,action.split('/')[0],data);
   return ok?redirect('/staff/records/'+kind+(editing?'/'+action.split('/')[0]:'')):message('عملیات انجام نشد',409);
  }
  if(workRoute){
   if(!canUseWork(user))return message('دسترسی غیرمجاز',403);
   const manager=user.role==='commercial_manager';
   if(path==='/staff/work')return response(workListView(user,await listWork(db,user),manager?await assignableOperators(db,user):[]));
   if(method==='GET'){
    const row=await workDetail(db,user,detailMatch[1]);
    return row?response(workDetailView(user,row,manager?await assignableOperators(db,user):[])):message('پرونده یافت نشد',404);
   }
   if((path==='/staff/work/create'||detailMatch?.[2]==='assign')&&!manager)return message('دسترسی غیرمجاز',403);
   const keys=path==='/staff/work/create'?['csrf','title','summary','kind','assignee']:detailMatch[2]==='assign'?['csrf','revision','assignee']:['csrf','revision','action'];
   let data;
   try{data=await readForm(request,keys,8192);}catch{return message('درخواست نامعتبر',400);}
   if(!await verifyStaffCsrf(request,data.csrf))return message('درخواست نامعتبر',403);
   if(path==='/staff/work/create'){
    const result=await createWork(db,user,data);
    return result.changed?redirect('/staff/work/'+result.id):message('عملیات انجام نشد',409);
   }
   // Same response for inaccessible, unknown, stale and invalid mutations.
   const result=detailMatch[2]==='assign'?await reassignWork(db,user,detailMatch[1],data):await transitionWork(db,user,detailMatch[1],data);
   return result.changed?redirect('/staff/work/'+detailMatch[1]):message('عملیات انجام نشد',409);
  }
  return await dashboard(db,user);
 }catch{return message('سرویس موقتاً در دسترس نیست',503);}
}
export default {fetch:staffPreview};

