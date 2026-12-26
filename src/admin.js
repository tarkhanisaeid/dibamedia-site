import {initializeStaff,listStaff,createStaff,disableStaff,activateStaff,rotateStaffKey} from './admin-accounts.js';
import {activateMembership,changeEnrollment} from './membership-activation.js';
import {saveShowcase,setShowcaseStatus,showcaseAdmin} from './home-showcase.js';
import {requestEvidence,issueEvidenceAccess,reviewEvidence,downloadEvidence,requestEvidenceRevision} from './membership-evidence.js';
import {requestCompletion} from './membership-completion.js';
import {membershipAdmin,reviewMembership} from './membership-intake.js';
import {saveDocument,publishDocument,documentAdmin} from './consortium-documents.js';
import {addAgentCommission,commissionPanel,salesMetrics} from './sales-commission.js';
import {reviewLead,adminLeadPanel} from './sales-leads.js';
import {salesView} from './sales-view.js';
import {createAgent,createReferral,transitionSales} from './sales-network.js';
import {revenueDashboard} from './revenue-dashboard.js';
import {createRevenuePlan,addRevenueShare,activateRevenuePlan,allocateRevenue} from './revenue-sharing.js';
import {recordSettlement,reverseSettlement} from './revenue-settlements.js';
import {revenuePanel} from './revenue-view.js';
import {financeDashboard} from './finance-dashboard.js';
import {createInstallment,recordPayment,reversePayment} from './contract-finance.js';
import {financePanel} from './contract-finance-view.js';
import {createObligation,transitionObligation} from './contract-obligations.js';
import {obligationsPanel} from './contract-obligations-view.js';
import {activateContractRights} from './contract-rights.js';
import {transitionContract,contractTransitions} from './contract-lifecycle.js';
import {addContractDocument,listContractDocuments,documentKinds} from './contract-documents.js';
import {saveContractLegal} from './contract-legal.js';
import {createContractFromOffer} from './contract-integration.js';
import {linkOfferRight,reviewOfferRights} from './offer-rights.js';
import {rightsMatrix} from './ip-rights-matrix.js';
import {createGrant,activateGrant,rightTypes} from './ip-rights.js';
import {createOffer,listOffers,offerTypes,exclusivityTypes,transitionOffer,offerTransitions} from './commercial-offers.js';
import {addDealEvent,listDealEvents,dealEventTypes} from './deal-room.js';
import {buyerAdmin,buyerAccess,buyerNote} from './buyer.js';
import {portalAdmin,issuePortal,reviewPortal,adminPortalImage} from './portal.js';
import {importsView,uploadImport,commitImport,discardImport,template} from './imports.js';
import {matchingView,confirmMatch} from './matching.js';
import {memberAdmin,writeMember} from './members.js';
import {catalogAdmin,saveCatalog} from './catalog.js';
import {visitorRoutes} from './visitor-copy.js';
import { editorView } from './editor-view.js';
import { historyView } from './history-view.js';
import { identity, configured, startSession, clearSession, validOrigin, validCsrf } from './auth.js';
import { saveDraft } from './draft-repository.js';
import { publishContent, restoreRevision } from './revision-repository.js';
import { sectionSchema } from './content-schema.js';
import { imageSlots } from './media-slots.js';
import { checkMedia, listMedia, serveMedia, uploadMedia, esc } from './media.js';
import { mediaView } from './media-view.js';
import { page, uiHeaders as headers, uiScript, dashboard } from './admin-ui.js';
import {renderContent} from './render-content.js';
import {publicPage,visitorPage} from './public-site.js';
import {updateInquiry,writeUpdate} from './operations.js';
import {operationsSummary,charts,inquiryView,updatesView} from './operations-view.js';
import {crm,writeRecord} from './crm.js';
import {crmView,crmDashboard} from './crm-view.js';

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
   const existing=await env.CMS_DB.prepare('SELECT draft FROM content WHERE locale=? AND section=?').bind(args.locale,args.section).first();
   const old=existing?JSON.parse(existing.draft):{};
   for(const k of schema.keys){
     if(typeof data[k]!=='string') throw new TypeError('Missing field');
     // Empty means use the existing static copy, not blank public headings.
     if(data[k].trim()) value[k]=data[k];
   }
   for(const k of schema.cardKeys||[]){
     const text=Object.hasOwn(data,k)?data[k]:old[k];
     if(typeof text==='string'&&text.trim())value[k]=text;
   }
   for(const slot of imageSlots[args.section]||[]){
     const id=Object.hasOwn(data,slot.key)?data[slot.key]:old[slot.key];
     if(id)value[slot.key]=id;
   }
   await checkMedia(env.CMS_DB,(imageSlots[args.section]||[]).map(slot=>value[slot.key]).filter(Boolean));
   result=await saveDraft(env.CMS_DB,{...args,value});
 }else if(path==='/admin/publish') result=await publishContent(env.CMS_DB,args);
 else result=await restoreRevision(env.CMS_DB,{...args,targetRevision:revisionNumber(data.targetRevision)});
 const back='/admin/content?lang='+args.locale+'&amp;section='+args.section;
 if(!result.saved) return page('<h1>تداخل نسخه</h1><p>محتوا در این فاصله تغییر کرده است. آخرین نسخه را باز کنید و دوباره تلاش کنید.</p><a href="'+back+'">بازگشت به ویرایشگر</a>',409,{},user);
 return redirect('/admin/content?lang='+args.locale+'&section='+args.section+'&done=1#'+args.section);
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
 // Staff sessions remain disabled until a complete route-level authorization policy is tested.
 if(user.role!=='admin'||user.email!=='dibamedia-admin')return page('<h1>دسترسی غیرمجاز</h1>',403);
 try{
   if(path==='/admin/users'||path.startsWith('/admin/users/')){
     if(user.role!=='admin'||user.email!=='dibamedia-admin')return page('<h1>دسترسی غیرمجاز</h1>',403,{},user);
     const hidden='<input type="hidden" name="csrf" value="'+esc(user.csrf)+'">';
     if(method==='POST'){
       const data=await form(request,4096);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       if(path==='/admin/users/init'){await initializeStaff(env.CMS_DB,user);return redirect('/admin/users');}
       if(path==='/admin/users/create'){
         const result=await createStaff(env.CMS_DB,user,data);
         return page('<h1>حساب غیرفعال ایجاد شد</h1><p>کلید فقط همین بار نمایش داده می‌شود. ورود کارکنان هنوز فعال نیست.</p><article><code dir="ltr">'+esc(result.key)+'</code></article><a href="/admin/users">بازگشت</a>',200,{'Referrer-Policy':'no-referrer','Cache-Control':'no-store'},user);
       }
       if(['/admin/users/activate','/admin/users/disable','/admin/users/rotate'].includes(path)){
         const revision=revisionNumber(data.revision);
         if(path.endsWith('/rotate')&&data.confirm_rotate!=='yes')throw new TypeError('Confirmation required');
         const operation=path.endsWith('/activate')?activateStaff:path.endsWith('/disable')?disableStaff:rotateStaffKey;
         const result=await operation(env.CMS_DB,user,data.id,revision);
         if(!result.changed)return page('<h1>تداخل نسخه یا وضعیت نامعتبر</h1><p>فهرست کاربران را دوباره باز کنید.</p><a href="/admin/users">بازگشت</a>',409,{},user);
         if(result.key)return page('<h1>کلید جدید کارکنان</h1><p>کلید قبلی و تمام نشست‌ها باطل شدند. کلید جدید فقط همین بار نمایش داده می‌شود.</p><article><code dir="ltr">'+esc(result.key)+'</code></article><a href="/admin/users">بازگشت</a>',200,{'Referrer-Policy':'no-referrer','Cache-Control':'no-store'},user);
         return redirect('/admin/users');
       }
       return page('<h1>مسیر نامعتبر</h1>',404,{},user);
     }
     if(method!=='GET'||path!=='/admin/users')return page('<h1>مسیر نامعتبر</h1>',404,{},user);
     const ready=await env.CMS_DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('admin_staff','admin_staff_sessions','admin_staff_audit','admin_staff_login_limits')").first();
     if(ready.n!==4)return page('<h1>مدیریت کاربران</h1><p>ورود کارکنان غیرفعال است.</p><form method="post" action="/admin/users/init">'+hidden+'<button>آماده‌سازی جداول کاربران</button></form>',200,{},user);
     const rows=await listStaff(env.CMS_DB,user);
     const labels={commercial_manager:'مدیر تجاری',commercial_operator:'کارشناس تجاری',content_manager:'مدیر محتوا',finance_officer:'کارشناس مالی',viewer:'ناظر'};
     const staffControl=(x,action,label)=>'<form method="post" action="/admin/users/'+action+'">'+hidden+'<input type="hidden" name="id" value="'+esc(x.id)+'"><input type="hidden" name="revision" value="'+esc(String(x.revision))+'">'+(action==='rotate'?'<label><input type="checkbox" name="confirm_rotate" value="yes" required> لغو کلید و نشست‌های قبلی را تأیید می‌کنم</label>':'')+'<button>'+label+'</button></form>';
     return page('<h1>مدیریت کاربران</h1><p class="notice">ورود کارکنان هنوز فعال نیست. فعال‌سازی حساب فقط وضعیت داخلی را تغییر می‌دهد. حساب‌های جدید غیرفعال هستند.</p><article><h2>ایجاد حساب</h2><form method="post" action="/admin/users/create">'+hidden+'<label>نام<input name="display_name" required maxlength="120"></label><label>ایمیل<input name="email" type="email" required maxlength="254"></label><label>نقش<select name="role">'+Object.entries(labels).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><button>ایجاد حساب غیرفعال</button></form></article><article><h2>کارکنان (حداکثر ۲۰۰)</h2>'+rows.map(x=>'<div class="track"><div><b>'+esc(x.display_name)+'</b><p>'+esc(x.email)+' · '+esc(labels[x.role]||x.role)+' · '+esc(x.status==='active'?'فعال':'غیرفعال')+'</p></div>'+staffControl(x,x.status==='active'?'disable':'activate',x.status==='active'?'غیرفعال‌سازی':'فعال‌سازی')+staffControl(x,'rotate','تعویض کلید و لغو نشست‌ها')+'</div>').join('')+'</article>',200,{},user);
   }
   if(method==='POST'){
     if(path==='/admin/contracts/activate-rights'){
       const data=await form(request,16000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       if(data.confirm_rights!=='yes')return page('<h1>تأیید شرایط واگذاری الزامی است</h1>',400,{},user);
       const result=await activateContractRights(env.CMS_DB,data.contract_id,user);
       return result.activated>0?redirect('/admin/contract-source?id='+encodeURIComponent(data.contract_id)):page('<h1>حقوق جدید فعال نشد</h1><p>وضعیت قرارداد، حقوق قبلاً فعال‌شده یا تداخل حقوق را بررسی کنید.</p>',409,{},user);
     }
     if(['/admin/showcase/save','/admin/showcase/status'].includes(path)){
       const data=await form(request,10000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       if(path.endsWith('/save'))await saveShowcase(env.CMS_DB,data,user);else await setShowcaseStatus(env.CMS_DB,data,user);
       return redirect('/admin/showcase');
     }
     if(path==='/admin/membership-applications/evidence-revision'){
       const data=await form(request,10000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       return await requestEvidenceRevision(env.CMS_DB,data,user)?redirect('/admin/membership-applications'):page('<h1>درخواست اصلاح قبلاً ثبت شده یا وضعیت پرونده تغییر کرده است</h1>',409,{},user);
     }
     if(path==='/admin/membership-applications/evidence-review'){
       const data=await form(request,10000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       return await reviewEvidence(env.CMS_DB,data,user)?redirect('/admin/membership-applications'):page('<h1>وضعیت مدرک تغییر کرده است</h1>',409,{},user);
     }
     if(path==='/admin/membership-applications/evidence-access'){
       const data=await form(request,10000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const key=await issueEvidenceAccess(env.CMS_DB,data,user);
       return new Response(key?'<html lang="fa" dir="rtl"><meta charset="utf-8"><h1>کلید موقت بارگذاری</h1><p>کلید را فقط از مسیر امن به نماینده مجاز شرکت تحویل دهید. اعتبار ۲۴ ساعت.</p><pre dir="ltr">'+key+'</pre><a href="/admin/membership-applications">بازگشت</a></html>':'پرونده واجد شرایط نیست',{status:key?200:409,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"}});
     }
     if(path==='/admin/membership-applications/evidence'){
       const data=await form(request,10000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       return await requestEvidence(env.CMS_DB,data,user)?redirect('/admin/membership-applications'):page('<h1>وضعیت پرونده تغییر کرده است</h1>',409,{},user);
     }
     if(path==='/admin/membership-applications/completion'){
       const data=await form(request,10000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       return await requestCompletion(env.CMS_DB,data,user)?redirect('/admin/membership-applications'):page('<h1>درخواست باز وجود دارد یا وضعیت پرونده تغییر کرده است</h1>',409,{},user);
     }
     if(path==='/admin/membership-applications/activate'||path==='/admin/membership-applications/enrollment-status'){
       const data=await form(request,10000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       if(user.role!=='admin')return page('<h1>دسترسی محدود</h1>',403,{},user);
       const action=path.endsWith('/activate')?activateMembership:changeEnrollment;
       return await action(env.CMS_DB,data,user)?redirect('/admin/membership-applications'):page('<h1>وضعیت پرونده یا عضویت تغییر کرده است</h1>',409,{},user);
     }
     if(path==='/admin/membership-applications/review'){
       const data=await form(request,10000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       return await reviewMembership(env.CMS_DB,data,user)?redirect('/admin/membership-applications'):page('<h1>وضعیت پرونده تغییر کرده است</h1>',409,{},user);
     }
     if(['/admin/documents/save','/admin/documents/publish'].includes(path)){
       const data=await form(request,180000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await (path.endsWith('/save')?saveDocument:publishDocument)(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/documents'):page('<h1>ثبت انجام نشد</h1>',409,{},user);
     }
     if(path==='/admin/sales/commission'){
       const data=await form(request,64000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await addAgentCommission(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/contract-source?id='+encodeURIComponent(data.contract_id)):page('<h1>ثبت سهم انجام نشد</h1>',409,{},user);
     }
     if(path==='/admin/sales/lead-review'){
       const data=await form(request,64000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await reviewLead(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/sales'):page('<h1>ثبت انجام نشد</h1><a href="/admin/sales">بازگشت</a>',409,{},user);
     }
     if(['/admin/sales/agent','/admin/sales/referral','/admin/sales/transition'].includes(path)){
       const data=await form(request,64000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const fn=({'/admin/sales/agent':createAgent,'/admin/sales/referral':createReferral,'/admin/sales/transition':transitionSales})[path];
       const result=await fn(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/sales'):page('<h1>ثبت انجام نشد؛ وضعیت رکورد را بررسی کنید</h1><a href="/admin/sales">بازگشت</a>',409,{},user);
     }
     if(['/admin/revenue/plan','/admin/revenue/share','/admin/revenue/activate','/admin/revenue/allocate','/admin/revenue/settle','/admin/revenue/reverse'].includes(path)){
       const data=await form(request,64000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const db=env.CMS_DB,action=path.split('/').pop();
       const checks={share:['SELECT contract_id FROM crm_revenue_plans WHERE id=?',data.plan_id],activate:['SELECT contract_id FROM crm_revenue_plans WHERE id=?',data.plan_id],allocate:['SELECT i.contract_id FROM crm_contract_payments p JOIN crm_contract_installments i ON i.id=p.installment_id WHERE p.id=?',data.payment_id],settle:['SELECT p.contract_id FROM crm_revenue_shares s JOIN crm_revenue_plans p ON p.id=s.plan_id WHERE s.id=?',data.share_id],reverse:['SELECT p.contract_id FROM crm_revenue_settlements t JOIN crm_revenue_shares s ON s.id=t.share_id JOIN crm_revenue_plans p ON p.id=s.plan_id WHERE t.id=?',data.settlement_id]};
       if(action!=='plan'){const [q,id]=checks[action];const row=await db.prepare(q).bind(id||'').first();if(!row||row.contract_id!==data.contract_id)return page('<h1>رکورد نامعتبر</h1>',409,{},user);}
       const result=await ({plan:()=>createRevenuePlan(db,data.contract_id,user),share:()=>addRevenueShare(db,data,user),activate:()=>activateRevenuePlan(db,data.plan_id,user),allocate:()=>allocateRevenue(db,data.payment_id,user),settle:()=>recordSettlement(db,data,user),reverse:()=>reverseSettlement(db,data,user)})[action]();
       return result.saved?redirect('/admin/contract-source?id='+encodeURIComponent(data.contract_id)):page('<h1>ثبت درآمد امکان‌پذیر نیست؛ وضعیت توافق یا مانده را بررسی کنید</h1>',409,{},user);
     }
     if(['/admin/contracts/finance/installment','/admin/contracts/finance/payment','/admin/contracts/finance/reverse'].includes(path)){
       const data=await form(request,64000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const db=env.CMS_DB;
       let result,id;
       if(path.endsWith('/installment')){result=await createInstallment(db,data,user);id=data.contract_id;}
       else if(path.endsWith('/payment')){result=await recordPayment(db,data,user);id=(await db.prepare('SELECT contract_id FROM crm_contract_installments WHERE id=?').bind(data.installment_id).first())?.contract_id;}
       else {result=await reversePayment(db,data,user);id=(await db.prepare('SELECT i.contract_id FROM crm_contract_payments p JOIN crm_contract_installments i ON i.id=p.installment_id WHERE p.id=?').bind(data.payment_id).first())?.contract_id;}
       return result.saved&&id?redirect('/admin/contract-source?id='+encodeURIComponent(id)):page('<h1>ثبت مالی امکان‌پذیر نیست؛ مبلغ، وضعیت یا سابقه را بررسی کنید</h1>',409,{},user);
     }
     if(path==='/admin/contracts/obligations/add'||path==='/admin/contracts/obligations/transition'){
       const data=await form(request,64000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const adding=path.endsWith('/add');
       const result=adding?await createObligation(env.CMS_DB,data,user):await transitionObligation(env.CMS_DB,data,user);
       if(!result.saved)return page('<h1>ثبت تعهد امکان‌پذیر نیست یا نسخه تغییر کرده است</h1>',409,{},user);
       const id=adding?data.contract_id:(await env.CMS_DB.prepare('SELECT contract_id FROM crm_contract_obligations WHERE id=?').bind(data.id).first())?.contract_id;
       return redirect('/admin/contract-source?id='+encodeURIComponent(id));
     }
     if(path==='/admin/contracts/transition'){
       const data=await form(request,32000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await transitionContract(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/contract-source?id='+encodeURIComponent(data.contract_id)):page('<h1>شرایط تغییر وضعیت فراهم نیست یا نسخه تغییر کرده است</h1>',409,{},user);
     }
     if(path==='/admin/contracts/documents/add'){
       const data=await form(request,32000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await addContractDocument(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/contract-source?id='+encodeURIComponent(data.contract_id)):page('<h1>ثبت سند امکان‌پذیر نیست</h1>',409,{},user);
     }
     if(path==='/admin/contracts/legal'){
       const data=await form(request,500000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await saveContractLegal(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/contract-source?id='+encodeURIComponent(data.contract_id)):page('<h1>قرارداد قابل ویرایش نیست یا نسخه تغییر کرده است</h1>',409,{},user);
     }
     if(path==='/admin/offers/create-contract'){
       const data=await form(request,16000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       await createContractFromOffer(env.CMS_DB,data.offer_id,user);
       const source=await env.CMS_DB.prepare('SELECT contract_id FROM crm_contract_offer_sources WHERE offer_id=?').bind(data.offer_id).first();
       return source?redirect('/admin/contract-source?id='+encodeURIComponent(source.contract_id)):page('<h1>پیشنهاد قابل تبدیل نیست</h1>',409,{},user);
     }
     if(path==='/admin/offers/link-right'){
       const data=await form(request,16000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await linkOfferRight(env.CMS_DB,data.offer_id,data.grant_id,user);
       const offer=await env.CMS_DB.prepare('SELECT opportunity_id FROM commercial_offers WHERE id=?').bind(data.offer_id).first();
       return result.saved&&offer?redirect('/admin/offers?id='+encodeURIComponent(offer.opportunity_id)):page('<h1>ارتباط نامعتبر یا تکراری</h1>',409,{},user);
     }
     if(path==='/admin/ip-rights/add'||path==='/admin/ip-rights/activate'){
       const data=await form(request,32000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=path.endsWith('/add')?await createGrant(env.CMS_DB,data,user):await activateGrant(env.CMS_DB,data.id,revisionNumber(data.revision),user);
       return result.saved?redirect('/admin/ip-rights'):page('<h1>تداخل حقوق، تغییر نسخه یا شناسه نامعتبر</h1><a href="/admin/ip-rights">بازگشت</a>',409,{},user,'catalog');
     }
     if(path==='/admin/offers/transition'){
       const data=await form(request,16000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const offer=await env.CMS_DB.prepare('SELECT opportunity_id FROM commercial_offers WHERE id=?').bind(data.id).first();
       if(!offer)return page('<h1>پیشنهاد یافت نشد</h1>',404,{},user);
       const result=await transitionOffer(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/offers?id='+encodeURIComponent(offer.opportunity_id)):page('<h1>وضعیت تغییر کرده یا پیشنهاد منقضی شده است.</h1>',409,{},user);
     }
     if(path==='/admin/offers/add'){
       const data=await form(request,64000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await createOffer(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/offers?id='+encodeURIComponent(data.opportunity_id)):page('<h1>فرصت یافت نشد</h1>',404,{},user);
     }

     if(path==='/admin/deal-room/add'){
       const data=await form(request,32000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await addDealEvent(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/deal-room?id='+encodeURIComponent(data.opportunity_id)):page('<h1>فرصت یافت نشد</h1>',404,{},user);
     }

     if(['/admin/buyers/access','/admin/buyers/feedback'].includes(path)){
       const data=await form(request,10000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       if(path.endsWith('/access')){
        const r=await buyerAccess(env.CMS_DB,data,user);
        if(!r.saved)return page('<h1>دسترسی صادر نشد</h1><a href="/admin/buyers">بازگشت</a>',409,{},user,'buyers');
        return data.action==='issue'?page('<article><h1>کلید اختصاصی خریدار</h1><p>کلید فقط اکنون نمایش داده می‌شود. آن را از مسیر امن به مشتری تحویل دهید.</p><input dir="ltr" readonly value="'+esc(r.key)+'"><p><a href="/admin/buyers">بازگشت</a></p></article>',200,{},user,'buyers'):redirect('/admin/buyers');
       }
       return await buyerNote(env.CMS_DB,data,user)?redirect('/admin/buyers'):page('<h1>تداخل نسخه</h1><a href="/admin/buyers">بازگشت</a>',409,{},user,'buyers');
     }
     if(['/admin/portal/access','/admin/portal/review'].includes(path)){
       const data=await form(request,10000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       if(path.endsWith('/access')){
        const r=await issuePortal(env.CMS_DB,data.id,user,data.action,data.confirm);
        if(!r.saved)return page('<h1>دسترسی صادر نشد</h1><a href="/admin/portal">بازگشت</a>',409,{},user,'portal');
        return data.action==='issue'?page('<article><h1>کلید اختصاصی شرکت</h1><p>این کلید فقط اکنون نمایش داده می‌شود. از مسیر امن به نماینده شرکت تحویل دهید.</p><input dir="ltr" readonly value="'+esc(r.key)+'"><p><a href="/admin/portal">بازگشت</a></p></article>',200,{},user,'portal'):redirect('/admin/portal');
       }
       return await reviewPortal(env.CMS_DB,data,user)?redirect('/admin/portal?id='+data.id):page('<h1>شرایط تغییر کرده یا ظرفیت تصویر تکمیل شده است</h1><a href="/admin/portal">بازگشت</a>',409,{},user,'portal');
     }
     if(path==='/admin/imports/preview'){
       let result;try{result=await uploadImport(request,env,user,validCsrf);}catch(error){if(error instanceof TypeError)return page(await importsView(env.CMS_DB,user,url.searchParams,[{n:'—',message:error.message}]),400,{},user,'imports');throw error;}
       if(result.forbidden)return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       return result.id?redirect('/admin/imports?id='+result.id):page(await importsView(env.CMS_DB,user,url.searchParams,result.errors),400,{},user,'imports');
     }
     if(['/admin/imports/commit','/admin/imports/discard'].includes(path)){
       const data=await form(request,10000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const saved=path.endsWith('/commit')?await commitImport(env.CMS_DB,data.id,user,data.confirm):await discardImport(env.CMS_DB,data.id,user);
       return saved?redirect('/admin/imports?id='+data.id):page('<h1>ورود انجام نشد؛ رکورد تکراری شده یا این فایل قبلاً پردازش شده است.</h1><a href="/admin/imports">بازگشت</a>',409,{},user,'imports');
     }
     if(path==='/admin/matching/confirm'){
       const data=await form(request,10000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await confirmMatch(env.CMS_DB,data,user);
       return result.saved?redirect('/admin/opportunities?id='+result.id+'&done=1'):page('<h1>تطبیق قبلاً ثبت شده یا شرایط تغییر کرده است</h1><a href="/admin/matching">بازخوانی تطبیق‌ها</a>',409,{},user,'matching');
     }
     if(['/admin/members/save','/admin/members/publish','/admin/members/unpublish'].includes(path)){
       const data=await form(request,100000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await writeMember(env.CMS_DB,data,user,path.split('/').at(-1));
       return result.saved?redirect('/admin/members?id='+result.id+'&done=1'):page('<h1>تداخل نسخه یا شناسه</h1><a href="/admin/members">بازخوانی</a>',409,{},user,'members');
     }
     if(path==='/admin/catalog/save'){const data=await form(request,150000);if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);const result=await saveCatalog(env.CMS_DB,data,user);return result.saved?redirect('/admin/catalog?id='+result.id+'&done=1'):page('<h1>شناسه تکراری یا تداخل نسخه</h1><a href="/admin/catalog">بازخوانی کاتالوگ</a>',409,{},user,'catalog');}
     const crmKind=path.split('/')[2];
     if(Object.hasOwn(crm,crmKind)&&path==='/admin/'+crmKind+'/save'){
       const data=await form(request,32000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       const result=await writeRecord(env.CMS_DB,crmKind,data,user);
       return result.saved?redirect('/admin/'+crmKind+'?id='+result.id+'&done=1'):page('<h1>رکورد تغییر کرده یا قبلاً ثبت شده است</h1><a href="/admin/'+crmKind+'">بازگشت و بازخوانی</a>',409,{},user,crmKind);
     }
     if(path==='/admin/inquiries/update'||['/admin/updates/save','/admin/updates/publish','/admin/updates/unpublish'].includes(path)){
       const data=await form(request,100000);
       if(!await validCsrf(request,env,user,data.csrf))return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       if(path==='/admin/inquiries/update'){
         const saved=await updateInquiry(env.CMS_DB,data,user);
         return saved?redirect('/admin/inquiries?id='+data.id+'&done=1'):page('<h1>تداخل نسخه پرونده</h1><p>صفحه را مجدداً باز کنید.</p>',409,{},user,'inquiries');
       }
       const result=await writeUpdate(env.CMS_DB,data,user,path.split('/').at(-1));
       return result.saved?redirect('/admin/updates?id='+result.id+'&done=1'):page('<h1>تداخل نسخه اطلاعیه</h1>',409,{},user,'updates');
     }
     if(path==='/admin/media/upload'){
       try{const upload=await uploadMedia(request,env,user);const back=['fa','en'].includes(upload.locale)&&sectionSchema.some(s=>s.id===upload.section)?'&lang='+upload.locale+'&section='+upload.section:'';return redirect('/admin/media?uploaded='+(upload.duplicate?'duplicate':'1')+back);}
       catch(error){if(error instanceof TypeError)return page('<h1>بارگذاری انجام نشد</h1><p class="notice warning">'+esc(error.message)+'</p><a class="btn secondary" href="/admin/media#upload">بازگشت به کتابخانه</a>',400,{},user,'media');throw error;}
     }
     if(path==='/admin/logout'){
       const data=await form(request,1024);
       if(!await validCsrf(request,env,user,data.csrf)) return page('<h1>درخواست نامعتبر</h1>',403,{},user);
       return redirect('/admin/login',{'Set-Cookie':clearSession()});
     }
     if(['/admin/save','/admin/publish','/admin/restore'].includes(path))return await contentWrite(request,env,user,path);
     return page('<h1>صفحه یافت نشد</h1>',404,{},user);
   }
   if(path.startsWith('/admin/media/file/')&&['GET','HEAD'].includes(method))return await serveMedia(env.CMS_DB,path.slice('/admin/media/file/'.length),true,method==='HEAD');
   if(method!=='GET')return page('<h1>روش نامعتبر</h1>',405,{Allow:'GET, POST'},user);
   if(path.startsWith('/admin/membership-applications/evidence-file/'))return await downloadEvidence(env.CMS_DB,path.slice('/admin/membership-applications/evidence-file/'.length),user);
   if(path==='/admin/showcase')return page(await showcaseAdmin(env.CMS_DB,user),200,{},user,'showcase');
   if(path==='/admin/membership-applications')return page(await membershipAdmin(env.CMS_DB,user),200,{},user,'membership-applications');
   if(path==='/admin/documents')return page(await documentAdmin(env.CMS_DB,user),200,{},user,'documents');
   if(path==='/admin/sales')return page(await salesView(env.CMS_DB,user)+await adminLeadPanel(env.CMS_DB,user)+await salesMetrics(env.CMS_DB,user),200,{},user,'sales');
   if(path==='/admin/revenue')return page(await revenueDashboard(env.CMS_DB,user),200,{},user,'revenue');
   if(path==='/admin/finance')return page(await financeDashboard(env.CMS_DB,user),200,{},user,'contracts');
   if(path==='/admin/contract-source'){
     const c=await env.CMS_DB.prepare('SELECT c.*,s.offer_id,s.terms_snapshot,s.offer_revision FROM crm_contracts c JOIN crm_contract_offer_sources s ON s.contract_id=c.id WHERE c.id=?').bind(url.searchParams.get('id')||'').first();
     if(!c)return page('<h1>قرارداد یافت نشد</h1>',404,{},user);
     const terms=JSON.parse(c.terms_snapshot);
     const conflicts=(await env.CMS_DB.prepare("SELECT DISTINCT a.id AS grant_id,a.right_type,a.territory AS requested_territory,b.territory AS conflicting_territory,b.starts_on,b.ends_on,b.licensee FROM commercial_offer_rights r JOIN ip_rights_grants a ON a.id=r.grant_id JOIN ip_rights_grants b ON a.id<>b.id AND a.ip_id=b.ip_id AND a.right_type=b.right_type AND (a.territory=b.territory OR a.territory='WORLD' OR b.territory='WORLD') AND a.starts_on<=b.ends_on AND a.ends_on>=b.starts_on AND (a.exclusivity='exclusive' OR b.exclusivity='exclusive') WHERE r.offer_id=? AND (b.status='active' OR EXISTS(SELECT 1 FROM commercial_offer_rights x WHERE x.offer_id=r.offer_id AND x.grant_id=b.id)) LIMIT 100").bind(c.offer_id).all()).results;
     const activationPanel='<article><h2>کنترل و فعال‌سازی حقوق</h2>'+ (conflicts.length?'<p>تداخل احتمالی شناسایی شد؛ فعال‌سازی مسدود است.</p>'+conflicts.map(x=>'<p>'+esc(x.right_type)+' · '+esc(x.requested_territory)+' / '+esc(x.conflicting_territory)+' · '+esc(x.starts_on)+' تا '+esc(x.ends_on)+' · '+esc(x.licensee)+'</p>').join(''):'<p>در بررسی فعلی تداخل ثبت‌شده‌ای یافت نشد؛ این نتیجه تأیید مالکیت نیست.</p>')+(['signed','in_execution'].includes(c.stage)&&!conflicts.length?'<form method="post" action="/admin/contracts/activate-rights"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="contract_id" value="'+esc(c.id)+'"><label><input type="checkbox" name="confirm_rights" value="yes" required> شرایط واگذاری را بررسی کرده‌ام.</label><button>فعال‌سازی حقوق قرارداد</button></form>':'')+'</article>';

     const stageLabels={draft:'پیش‌نویس',review:'بررسی حقوقی',signed:'امضاشده',in_execution:'در حال اجرا',completed:'تکمیل‌شده',cancelled:'لغوشده'};
     const events=(await env.CMS_DB.prepare('SELECT * FROM crm_contract_events WHERE contract_id=? ORDER BY revision DESC LIMIT 100').bind(c.id).all()).results;
     const next=contractTransitions[c.stage]||[];
     const lifecyclePanel='<article><h2>گردش تأیید قرارداد</h2><p>وضعیت فعلی: '+esc(stageLabels[c.stage]||c.stage)+'</p>'+(next.length?'<form method="post" action="/admin/contracts/transition"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="contract_id" value="'+esc(c.id)+'"><input type="hidden" name="revision" value="'+esc(String(c.revision))+'"><input type="hidden" name="from_stage" value="'+esc(c.stage)+'"><label>مرحله بعد<select name="to_stage">'+next.map(k=>'<option value="'+k+'">'+esc(stageLabels[k])+'</option>').join('')+'</select></label><label>توضیحات (برای لغو الزامی)<textarea name="note" maxlength="4000"></textarea></label><button>ثبت تغییر وضعیت</button></form>':'')+'<h3>تاریخچه</h3>'+events.map(e=>'<p>'+esc(stageLabels[e.from_stage]||e.from_stage)+' ← '+esc(stageLabels[e.to_stage]||e.to_stage)+' · '+esc(e.created_at)+' · '+esc(e.actor)+'</p><p>'+esc(e.note)+'</p>').join('')+'</article>';

     const docs=await listContractDocuments(env.CMS_DB,c.id,user);
     const docLabels={draft:'پیش‌نویس',signed:'قرارداد امضاشده',nda:'محرمانگی',ownership:'مالکیت',annex:'الحاقیه',other:'سایر'};
     const docsPanel='<article><h2>مستندات قرارداد</h2><p>ثبت مرجع سند؛ فایل در این سامانه بارگذاری نمی‌شود.</p>'+docs.map(d=>'<section><h3>'+esc(d.title)+'</h3><p>'+esc(docLabels[d.kind])+' · '+esc(d.version_label)+' · '+esc(d.created_at)+'</p><p>'+esc(d.reference)+'</p></section>').join('')+(!['cancelled','completed'].includes(c.stage)?'<form method="post" action="/admin/contracts/documents/add"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="contract_id" value="'+esc(c.id)+'"><label>نوع سند<select name="kind">'+documentKinds.map(k=>'<option value="'+k+'">'+esc(docLabels[k])+'</option>').join('')+'</select></label><label>عنوان<input name="title" required maxlength="180"></label><label>مرجع خصوصی سند<input name="reference" required maxlength="2000"></label><label>نسخه<input name="version_label" maxlength="80"></label><button>ثبت مرجع سند</button></form>':'')+'</article>';

     const legal=await env.CMS_DB.prepare('SELECT * FROM crm_contract_legal WHERE contract_id=?').bind(c.id).first();
     const legalFields=[['party_a','طرف اول',500],['party_b','طرف دوم',500],['governing_law','قانون حاکم',500],['terms_fa','مفاد فارسی',30000],['terms_en','مفاد انگلیسی',30000]];
     const legalPanel='<article><h2>اطلاعات حقوقی قرارداد</h2>'+(c.stage==='draft'?'<form method="post" action="/admin/contracts/legal"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="contract_id" value="'+esc(c.id)+'"><input type="hidden" name="revision" value="'+esc(String(legal?.revision??-1))+'">'+legalFields.map(([k,label,max])=>'<label>'+esc(label)+'<textarea name="'+k+'" maxlength="'+max+'" dir="'+(k==='terms_en'?'ltr':'auto')+'" rows="'+(max===30000?12:2)+'">'+esc(legal?.[k]||'')+'</textarea></label>').join('')+'<button>ذخیره مفاد قرارداد</button></form>':legalFields.map(([k,label])=>'<h3>'+esc(label)+'</h3><pre style="white-space:pre-wrap">'+esc(legal?.[k]||'—')+'</pre>').join(''))+'</article>';
     const rights=(await env.CMS_DB.prepare('SELECT g.right_type,g.territory,g.exclusivity,g.starts_on,g.ends_on,g.status,i.title_fa,i.title_en FROM commercial_offer_rights r JOIN ip_rights_grants g ON g.id=r.grant_id JOIN ip_catalog i ON i.id=g.ip_id WHERE r.offer_id=? LIMIT 100').bind(c.offer_id).all()).results;
     const rightsPanel='<article><h2>حقوق مرتبط با پیشنهاد</h2><p>نمایش وضعیت فعلی حقوق؛ ثبت قرارداد به معنی فعال‌سازی نیست.</p>'+rights.map(g=>'<p>'+esc(g.title_fa||g.title_en)+' · '+esc(g.right_type)+' · '+esc(g.territory)+' · '+esc(g.exclusivity)+' · '+esc(g.starts_on)+' تا '+esc(g.ends_on)+' · '+esc(g.status)+'</p>').join('')+(rights.length?'':'<p>حقوق مرتبط ثبت نشده است.</p>')+'</article>';

     const labels={title:'عنوان',offer_type:'نوع معامله',amount_minor:'مبلغ (واحد خرد)',currency:'ارز',territory:'قلمرو',rights_scope:'حقوق',exclusivity:'انحصار',term_months:'مدت (ماه)',royalty_bps:'حق امتیاز (واحد پایه)',payment_terms:'شرایط پرداخت',valid_until:'اعتبار پیشنهاد'};
     return page('<h1>'+esc(c.title)+'</h1><p>وضعیت: '+esc(c.stage)+'</p><p><a href="/admin/offers?id='+esc(c.opportunity_id)+'">بازگشت به پیشنهادها</a></p><article><h2>شرایط اولیه توافق</h2>'+Object.entries(labels).map(([k,v])=>'<p><strong>'+esc(v)+'</strong>: '+esc(String(terms[k]??'—'))+'</p>').join('')+'</article>'+legalPanel+rightsPanel+docsPanel+lifecyclePanel+activationPanel+await obligationsPanel(env.CMS_DB,c,user)+ '<p><a href="/admin/finance">داشبورد مالی سراسری</a></p>'+await financePanel(env.CMS_DB,c,user)+await revenuePanel(env.CMS_DB,c,user)+await commissionPanel(env.CMS_DB,c,user),200,{},user,'contracts');
   }
   if(path==='/admin/offers'){
     const id=url.searchParams.get('id')||'';
     const offers=await listOffers(env.CMS_DB,id,user);
     const sources=(await env.CMS_DB.prepare('SELECT s.offer_id,s.contract_id FROM crm_contract_offer_sources s JOIN commercial_offers o ON o.id=s.offer_id WHERE o.opportunity_id=?').bind(id).all()).results;
     const sourceMap=new Map(sources.map(s=>[s.offer_id,s.contract_id]));
     const contractAction=o=>sourceMap.has(o.id)?'<p><a href="/admin/contract-source?id='+esc(sourceMap.get(o.id))+'">مشاهده قرارداد مرتبط</a></p>':o.stage==='accepted'?'<form method="post" action="/admin/offers/create-contract"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="offer_id" value="'+esc(o.id)+'"><button>ایجاد پیش‌نویس قرارداد</button></form>':'';

     const candidates=(await env.CMS_DB.prepare("SELECT g.id,g.right_type,g.territory,c.title_fa,c.title_en FROM ip_rights_grants g JOIN ip_catalog c ON c.id=g.ip_id WHERE g.opportunity_id=? AND g.status='draft' ORDER BY g.created_at DESC LIMIT 200").bind(id).all()).results;
     const rightsPanels=new Map();
     for(const o of offers){
       const review=await reviewOfferRights(env.CMS_DB,o.id,user);
       rightsPanels.set(o.id,'<details><summary>حقوق مرتبط ('+review.linked+')</summary>'+review.reviewed.map(r=>'<p>'+esc(r.grant.right_type)+' · '+esc(r.grant.territory)+' · '+esc(r.grant.status)+'</p>'+r.conflicts.map(c=>'<p class="notice">تداخل: '+esc(c.licensee)+' · '+esc(c.territory)+' · '+esc(c.starts_on)+' تا '+esc(c.ends_on)+'</p>').join('')).join('')+(o.stage==='draft'&&candidates.length?'<form method="post" action="/admin/offers/link-right"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="offer_id" value="'+esc(o.id)+'"><label>واگذاری مرتبط<select name="grant_id">'+candidates.map(g=>'<option value="'+esc(g.id)+'">'+esc(g.title_fa||g.title_en)+' · '+esc(g.right_type)+' · '+esc(g.territory)+'</option>').join('')+'</select></label><button>اتصال حقوق</button></form>':'')+'</details>');
     }

     const labels={draft:'پیش‌نویس',review:'بررسی',approved:'تأیید',sent:'ثبت ارسال انجام‌شده',accepted:'پذیرفته‌شده',rejected:'ردشده',expired:'منقضی‌شده',withdrawn:'پس‌گرفته‌شده'};
     const events=(await env.CMS_DB.prepare('SELECT e.* FROM commercial_offer_events e JOIN commercial_offers o ON o.id=e.offer_id WHERE o.opportunity_id=? ORDER BY e.created_at DESC,e.revision DESC LIMIT 500').bind(id).all()).results;
     const controls=o=>{const next=offerTransitions[o.stage]||[];return (next.length?'<form method="post" action="/admin/offers/transition">'+Object.entries({csrf:user.csrf,id:o.id,from_stage:o.stage,revision:String(o.revision)}).map(([k,v])=>'<input type="hidden" name="'+esc(k)+'" value="'+esc(v)+'">').join('')+'<label>وضعیت بعدی<select name="to_stage">'+next.map(v=>'<option value="'+esc(v)+'">'+esc(labels[v])+'</option>').join('')+'</select></label><label>توضیحات<textarea name="note" maxlength="2000"></textarea></label><button>ثبت تغییر وضعیت</button></form>':'')+'<details><summary>تاریخچه وضعیت</summary>'+events.filter(e=>e.offer_id===o.id).map(e=>'<p>'+esc(labels[e.from_stage]||e.from_stage)+' ← '+esc(labels[e.to_stage]||e.to_stage)+' · '+esc(e.created_at)+' · '+esc(e.actor)+'<br>'+esc(e.note)+'</p>').join('')+'</details>'};

     const opportunity=await env.CMS_DB.prepare('SELECT title FROM crm_opportunities WHERE id=?').bind(id).first();
     if(!opportunity)return page('<h1>فرصت یافت نشد</h1>',404,{},user);
     const field=(label,name,attrs='')=>'<label>'+label+'<input name="'+name+'" '+attrs+'></label>';
     const select=(label,name,values)=>'<label>'+label+'<select name="'+name+'">'+values.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label>';
     return page('<h1>پیشنهادهای تجاری · '+esc(opportunity.title)+'</h1><a href="/admin/deal-room?id='+esc(id)+'">اتاق مذاکره</a><article><h2>پیش‌نویس جدید</h2><form method="post" action="/admin/offers/add"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="opportunity_id" value="'+esc(id)+'">'+field('عنوان','title','required maxlength="180"')+select('نوع معامله','offer_type',offerTypes)+field('کد ارز (ISO)','currency','required pattern="[A-Z]{3}" maxlength="3"')+field('مبلغ در کوچک‌ترین واحد ارز','amount_minor','required type="number" min="0" step="1"')+field('قلمرو','territory','maxlength="500"')+field('حقوق قابل واگذاری','rights_scope','maxlength="4000"')+select('انحصار','exclusivity',exclusivityTypes)+field('مدت (ماه)','term_months','type="number" min="1" max="1200"')+field('حق امتیاز (۱۰۰ واحد = ۱ درصد)','royalty_bps','type="number" min="0" max="10000"')+field('شرایط پرداخت','payment_terms','maxlength="4000"')+field('اعتبار تا','valid_until','type="date"')+'<button>ذخیره پیش‌نویس</button></form></article><article><h2>پیشنهادهای ثبت‌شده</h2>'+offers.map(o=>'<section><h3>'+esc(o.title)+'</h3><p>'+esc(o.currency)+' · '+esc(String(o.amount_minor))+' (واحد خرد) · '+esc(labels[o.stage]||o.stage)+'</p><p>'+esc(o.territory)+' · '+esc(o.rights_scope)+'</p>'+(rightsPanels.get(o.id)||'')+contractAction(o)+controls(o)+'</section>').join('')+'</article>',200,{},user,'opportunities');
   }
   if(path==='/admin/deal-room'){
     const id=url.searchParams.get('id')||'';
     const events=await listDealEvents(env.CMS_DB,id);
     const opportunity=await env.CMS_DB.prepare('SELECT title FROM crm_opportunities WHERE id=?').bind(id).first();
     if(!opportunity)return page('<h1>فرصت یافت نشد</h1>',404,{},user);
     const scheduled=(await env.CMS_DB.prepare("SELECT id,title,due_on,owner FROM crm_tasks WHERE opportunity_id=? AND stage IN ('todo','doing') ORDER BY CASE WHEN due_on='' THEN 1 ELSE 0 END,due_on,id LIMIT 30").bind(id).all()).results;
     const schedulePanel='<article><h2>جلسات و اقدامات برنامه‌ریزی‌شده</h2><p class="hint">برای برنامه‌ریزی جلسه، یک اقدام با عنوان جلسه و تاریخ سررسید ثبت کنید. سوابق فعالیت‌های انجام‌شده جداگانه ثبت می‌شوند.</p><p><a class="btn" href="/admin/tasks?id=new&amp;opportunity='+encodeURIComponent(id)+'">+ برنامه‌ریزی جلسه یا پیگیری</a> · <a href="/admin/tasks?view=calendar">تقویم تجاری</a></p>'+(scheduled.length?scheduled.map(t=>'<div class="track"><a href="/admin/tasks?id='+encodeURIComponent(t.id)+'">'+esc(t.title)+'</a><small>'+esc(t.due_on||'بدون تاریخ')+' · '+esc(t.owner||'بدون مسئول')+'</small></div>').join(''):'<p>اقدام بازی ثبت نشده است.</p>')+'</article>';
     return page('<h1>اتاق مذاکره · '+esc(opportunity.title)+'</h1><p><a href="/admin/opportunities?id='+esc(id)+'">بازگشت به فرصت</a> · <a href="/admin/offers?id='+esc(id)+'">پیشنهادهای تجاری</a></p>'+schedulePanel+'<article><form method="post" action="/admin/deal-room/add"><input type="hidden" name="csrf" value="'+esc(user.csrf)+'"><input type="hidden" name="opportunity_id" value="'+esc(id)+'"><label>نوع فعالیت<select name="kind">'+Object.entries(dealEventTypes).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select></label><label>موضوع<input name="subject" required maxlength="180"></label><label>شرح<textarea name="body" maxlength="6000"></textarea></label><button>ثبت فعالیت</button></form></article><article><h2>سوابق مذاکره</h2>'+ (events.length?events.map(e=>'<section><h3>'+esc(e.subject)+'</h3><small>'+esc(dealEventTypes[e.kind])+' · '+esc(e.created_at)+'</small><p style="white-space:pre-wrap">'+esc(e.body)+'</p></section>').join(''):'<p>هنوز فعالیتی ثبت نشده است.</p>')+'</article>',200,{},user,'opportunities');
   }
   if(path==='/admin/ui.js')return new Response(uiScript,{headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
   const crmKind=path.split('/')[2];
   if(path==='/admin/contracts'&&url.searchParams.get('id')){const source=await env.CMS_DB.prepare('SELECT contract_id FROM crm_contract_offer_sources WHERE contract_id=?').bind(url.searchParams.get('id')).first();if(source)return redirect('/admin/contract-source?id='+encodeURIComponent(source.contract_id));}
   if(Object.hasOwn(crm,crmKind)&&path==='/admin/'+crmKind)return page(await crmView(env.CMS_DB,user,crmKind,url.searchParams),200,{},user,crmKind);
   if(path.startsWith('/admin/portal/image/'))return adminPortalImage(env.CMS_DB,path.split('/').at(-1));
   if(path==='/admin/buyers')return page(await buyerAdmin(env.CMS_DB,user,url.searchParams),200,{},user,'buyers');
   if(path==='/admin/portal')return page(await portalAdmin(env.CMS_DB,user,url.searchParams),200,{},user,'portal');
   if(path==='/admin/imports/template')return template(url.searchParams.get('kind'));
   if(path==='/admin/imports')return page(await importsView(env.CMS_DB,user,url.searchParams),200,{},user,'imports');
   if(path==='/admin/matching')return page(await matchingView(env.CMS_DB,user,url.searchParams),200,{},user,'matching');
   if(path==='/admin/members')return page(await memberAdmin(env.CMS_DB,user,url.searchParams),200,{},user,'members');
   if(path==='/admin/ip-rights'){
     if(user.role!=='admin')return page('<h1>دسترسی غیرمجاز</h1>',403,{},user);
     const items=(await env.CMS_DB.prepare("SELECT id,title_fa,title_en FROM ip_catalog ORDER BY title_fa LIMIT 500").all()).results;
     const grants=(await env.CMS_DB.prepare("SELECT g.*,c.title_fa,c.title_en FROM ip_rights_grants g JOIN ip_catalog c ON c.id=g.ip_id ORDER BY g.created_at DESC LIMIT 200").all()).results;
     const labels={broadcast:'پخش',digital:'دیجیتال',adaptation:'اقتباس',publishing:'نشر',merchandise:'محصولات جانبی',advertising:'تبلیغات',localization:'بومی‌سازی',events:'رویدادها',other:'سایر'};
     const hidden=(k,v)=>'<input type="hidden" name="'+esc(k)+'" value="'+esc(String(v))+'">';
     const field=(label,name,attrs)=>'<label>'+label+'<input name="'+name+'" '+attrs+'></label>';
     return page('<h1>مدیریت حقوق آثار</h1><p><a href="/admin/catalog">کاتالوگ آثار</a></p>'+await rightsMatrix(env.CMS_DB,user,url.searchParams)+'<article><h2>ثبت پیش‌نویس واگذاری</h2><form method="post" action="/admin/ip-rights/add">'+hidden('csrf',user.csrf)+'<label>اثر<select name="ip_id" required>'+items.map(i=>'<option value="'+esc(i.id)+'">'+esc(i.title_fa||i.title_en)+'</option>').join('')+'</select></label><label>نوع حقوق<select name="right_type">'+rightTypes.map(t=>'<option value="'+esc(t)+'">'+esc(labels[t])+'</option>').join('')+'</select></label>'+field('شناسه فرصت تجاری (اختیاری)','opportunity_id','maxlength="36"')+field('کد کشور یا WORLD','territory','required pattern="[A-Z]{2}|WORLD" maxlength="5"')+'<label>انحصار<select name="exclusivity"><option value="nonexclusive">غیرانحصاری</option><option value="exclusive">انحصاری</option></select></label>'+field('دریافت‌کننده مجوز','licensee','required maxlength="200"')+field('شروع','starts_on','required type="date"')+field('پایان','ends_on','required type="date"')+'<label>یادداشت<textarea name="notes" maxlength="4000"></textarea></label><button>ثبت پیش‌نویس</button></form></article><article><h2>واگذاری‌ها</h2>'+grants.map(g=>'<section><h3>'+esc(g.title_fa||g.title_en)+' · '+esc(labels[g.right_type])+'</h3><p>'+esc(g.territory)+' · '+esc(g.exclusivity==='exclusive'?'انحصاری':'غیرانحصاری')+' · '+esc(g.licensee)+' · '+esc(g.starts_on)+' تا '+esc(g.ends_on)+' · '+esc(({draft:'پیش‌نویس',active:'فعال',ended:'پایان‌یافته',cancelled:'لغوشده'})[g.status])+'</p>'+(g.status==='draft'?'<form method="post" action="/admin/ip-rights/activate">'+hidden('csrf',user.csrf)+hidden('id',g.id)+hidden('revision',g.revision)+'<button>فعال‌سازی با کنترل تداخل</button></form>':'')+'</section>').join('')+'</article>',200,{},user,'catalog');
   }
   if(path==='/admin/catalog')return page('<p><a href="/admin/ip-rights">مدیریت حقوق آثار</a></p>'+await catalogAdmin(env.CMS_DB,user,url.searchParams),200,{},user,'catalog');
   if(path==='/admin/inquiries')return page((url.searchParams.get('done')==='1'?'<p class="notice">پرونده به‌روزرسانی شد.</p>':'')+await inquiryView(env.CMS_DB,user,{id:url.searchParams.get('id'),status:url.searchParams.get('status')||'all',visitor:url.searchParams.get('visitor')||'all',page:url.searchParams.has('page')?revisionNumber(url.searchParams.get('page')):1}),200,{},user,'inquiries');
   if(path==='/admin/updates')return page((url.searchParams.get('done')==='1'?'<p class="notice">اطلاعیه به‌روزرسانی شد.</p>':'')+await updatesView(env.CMS_DB,user,url.searchParams.get('id')),200,{},user,'updates');
   if(path==='/admin/media')return page(await mediaView(env.CMS_DB,user,{locale:url.searchParams.get('lang'),section:url.searchParams.get('section'),uploaded:url.searchParams.get('uploaded')==='1',duplicate:url.searchParams.get('uploaded')==='duplicate'}),200,{},user,'media');
   if(path==='/admin/preview'){
     const locale=url.searchParams.get('lang')||'fa';if(!['fa','en'].includes(locale))throw new TypeError('Invalid locale');
     const visitor=url.searchParams.get('visitor');if(visitor){if(!visitorRoutes.some(r=>r[0]===visitor))throw new TypeError('Invalid visitor');return visitorPage(env.CMS_DB,locale,visitor,{preview:true});}
     const {results}=await env.CMS_DB.prepare('SELECT section,draft FROM content WHERE locale=?').bind(locale).all();
     const raw=await publicPage(env.CMS_DB,locale,{preview:true});
     return renderContent(raw,env.CMS_DB,locale,{preview:true,rows:results.map(row=>({section:row.section,content:JSON.parse(row.draft)}))});
   }
   if(path==='/admin/history'){
     const locale=url.searchParams.get('lang')||'fa';
     const section=url.searchParams.get('section');
     const before=url.searchParams.has('before')?revisionNumber(url.searchParams.get('before')):Number.MAX_SAFE_INTEGER;
     return page(await historyView(env.CMS_DB,{locale,section,actor:user,before}),200,{},user,locale);
   }
   if(path==='/admin/content'){
     const locale=url.searchParams.get('lang')||'fa';
     if(!['fa','en'].includes(locale))throw new TypeError('Invalid locale');
     const notice=url.searchParams.get('done')==='1'?'<p class="notice">عملیات با موفقیت انجام شد.</p>':'';
     return page(notice+await editorView(env.CMS_DB,locale,user,url.searchParams.get('section')||'hero'),200,{},user,locale);
   }
   if(path!=='/admin'&&path!=='/admin/') return page('<h1>صفحه یافت نشد</h1>',404,{},user);
   const {results}=await env.CMS_DB.prepare('SELECT locale,section,draft,published FROM content').all();
   return page(await crmDashboard(env.CMS_DB)+charts(await operationsSummary(env.CMS_DB))+dashboard(results,await listMedia(env.CMS_DB),true),200,{},user,'dashboard');
 }catch(error){return page('<h1>عملیات انجام نشد</h1><p>'+ (error instanceof TypeError?'اطلاعات ورودی نامعتبر است.':'خطا در دریافت یا ذخیره اطلاعات؛ دوباره تلاش کنید.')+'</p><a href="/admin">بازگشت به داشبورد</a>',error instanceof TypeError?400:503,{},user);}
}
