import {recordId,markets,assets,services} from './operations.js';
const text=(label,max=160,required=false)=>({label,max,required,type:'text'});
const select=(label,options)=>({label,options,type:'select',required:true});
const ref=(label,kind,required=false,immutable=false)=>({label,kind,type:'ref',required,immutable});
const date=label=>({label,type:'date'});
const notes={label:'یادداشت داخلی / شرح',type:'textarea',max:6000};
const money={amount:{label:'ارزش یا مبلغ (اختیاری)',type:'amount',max:22},currency:{label:'واحد پول',type:'currency',options:{IRR:'ریال',IRT:'تومان',USD:'دلار آمریکا',EUR:'یورو',CNY:'یوان',RUB:'روبل',OTHER:'سایر'}}};
const stages={
 projects:{assessment:'ارزیابی',planning:'برنامه‌ریزی',active:'در اجرا',onhold:'متوقف موقت',completed:'تکمیل‌شده',closed:'بسته‌شده'},
 partners:{prospect:'بالقوه',active:'فعال',onhold:'متوقف موقت',archived:'بایگانی'},
 opportunities:{identified:'شناسایی‌شده',qualified:'ارزیابی‌شده',proposal:'پیشنهاد تجاری',negotiation:'مذاکره',won:'موفق',lost:'ناموفق',onhold:'متوقف موقت'},
 contracts:{draft:'پیش‌نویس',review:'بررسی',signed:'امضاشده',in_execution:'در اجرا',completed:'تکمیل‌شده',cancelled:'لغوشده'},
 tasks:{todo:'در انتظار اقدام',doing:'در حال انجام',done:'انجام‌شده',cancelled:'لغوشده'}
};
export const crm={
 projects:{label:'پروژه‌های تجاری‌سازی',singular:'پروژه',hint:'مدیریت مسیر تجاری‌سازی دارایی‌ها، از ارزیابی تا اجرا و تکمیل.',fields:{title:text('عنوان پروژه',180,true),inquiry_id:ref('پرونده ورودی','inquiries',false,true),market:select('بازار هدف',markets),asset:select('نوع دارایی',assets),service:select('خدمت اصلی',services),owner:text('مسئول پروژه'),stage:select('مرحله پروژه',stages.projects),notes}},
 partners:{label:'شرکا و سازمان‌ها',singular:'شریک',hint:'شبکه همکاری داخلی و بین‌المللی، تولید، توزیع، نشر و سرمایه‌گذاری.',fields:{title:text('نام سازمان / شریک',180,true),kind:select('نوع شریک',{rights_owner:'صاحب حقوق',studio:'استودیو',publisher:'ناشر',manufacturer:'تولیدکننده',retailer:'فروشنده / توزیع‌کننده',platform:'پلتفرم',investor:'سرمایه‌گذار',agency:'نهاد / کارگزار',other:'سایر'}),market:select('بازار',markets),country:text('کشور / شهر'),contact_name:text('نام فرد رابط'),email:{...text('ایمیل',254),type:'email'},phone:text('تلفن',40),stage:select('وضعیت',stages.partners),notes}},
 opportunities:{label:'فرصت‌های تجاری',singular:'فرصت',hint:'پیگیری فروش، مجوز بهره‌برداری، توسعه محصول و مشارکت.',fields:{title:text('عنوان فرصت',180,true),project_id:ref('پروژه','projects',true,true),partner_id:ref('شریک تجاری','partners'),market:select('بازار',markets),kind:select('نوع فرصت',{sell:'فروش و توزیع',licensing:'مجوز بهره‌برداری',product:'توسعه محصول',partnership:'مشارکت',investment:'سرمایه‌گذاری',other:'سایر'}),stage:select('مرحله تجاری',stages.opportunities),...money,notes}},
 contracts:{label:'قراردادها',singular:'قرارداد',hint:'ثبت وضعیت واقعی قرارداد و تاریخ‌ها؛ این بخش ابزار امضای الکترونیکی نیست.',fields:{title:text('عنوان قرارداد',180,true),opportunity_id:ref('فرصت تجاری','opportunities',true,true),reference_no:text('شماره / مرجع قرارداد'),stage:select('وضعیت ثبت‌شده',stages.contracts),signed_on:date('تاریخ امضا'),start_on:date('آغاز'),end_on:date('پایان'),...money,notes}},
 tasks:{label:'کارها و پیگیری‌ها',singular:'کار',hint:'تعریف کار بعدی، مسئول و سررسید پروژه‌ها و فرصت‌ها.',fields:{title:text('عنوان اقدام',180,true),project_id:ref('پروژه','projects',true,true),opportunity_id:ref('فرصت مرتبط','opportunities'),owner:text('مسئول پیگیری'),due_on:date('تاریخ سررسید'),priority:select('اولویت',{normal:'عادی',high:'زیاد',low:'کم'}),stage:select('وضعیت',stages.tasks),notes}}
};
export function definition(kind){if(!Object.hasOwn(crm,kind))throw new TypeError('Unknown CRM record');return crm[kind];}
export const table=kind=>{definition(kind);return 'crm_'+kind;};
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const isDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export async function getRecord(db,kind,id){if(!recordId(id))throw new TypeError('Invalid record');return db.prepare('SELECT * FROM '+table(kind)+' WHERE id=?').bind(id).first();}
export async function writeRecord(db,kind,data,actor){
 const {fields}=definition(kind),t=table(kind),isNew=!data.id,id=data.id||crypto.randomUUID(),rev=Number(data.revision);
 if(!recordId(id)||!/^(0|[1-9]\d*)$/.test(data.revision||'')||!Number.isSafeInteger(rev)||(isNew&&rev!==0))throw new TypeError('Invalid revision');
 const old=isNew?null:await getRecord(db,kind,id);
 if(!isNew&&(!old||old.revision!==rev))return {id,saved:false};
 if(kind==='contracts'&&!isNew&&await db.prepare('SELECT contract_id FROM crm_contract_offer_sources WHERE contract_id=?').bind(id).first())throw new TypeError('Offer-derived contracts must be managed through the contract workflow');
 const values={};
 for(const [key,f] of Object.entries(fields)){
  const v=data[key];
  if(typeof v!=='string'||v.length>(f.max||254)||(f.required&&!v.trim()))throw new TypeError('Invalid '+key);
  let val=v.trim();
  if(f.type==='select'&&!Object.hasOwn(f.options,val))throw new TypeError('Invalid enum');
  if(f.type==='currency'&&val&&!Object.hasOwn(f.options,val))throw new TypeError('Invalid currency');
  if(f.type==='date'&&val&&!isDate(val))throw new TypeError('Invalid date');
  if(f.type==='amount'&&val&&!/^\d{1,16}(?:\.\d{1,4})?$/.test(val))throw new TypeError('Invalid amount');
  if(f.type==='email'&&val&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val))throw new TypeError('Invalid email');
  if(f.type==='ref'){
   if(val&&!recordId(val))throw new TypeError('Invalid relation');
   val=val||null;
   if(old&&f.immutable&&old[key]!==val)throw new TypeError('Immutable relation');
   if(val&&!await db.prepare('SELECT id FROM '+(f.kind==='inquiries'?'inquiries':table(f.kind))+' WHERE id=?').bind(val).first())throw new TypeError('Unknown relation');
  }
  values[key]=val;
 }
 if('amount' in values&&Boolean(values.amount)!==Boolean(values.currency))throw new TypeError('Amount and currency required together');
 if(kind==='contracts'&&((['signed','in_execution','completed'].includes(values.stage)&&!values.signed_on)||(values.start_on&&values.end_on&&values.start_on>values.end_on)))throw new TypeError('Invalid contract dates');
 if(kind==='tasks'&&values.opportunity_id&&!await db.prepare('SELECT id FROM crm_opportunities WHERE id=? AND project_id=?').bind(values.opportunity_id,values.project_id).first())throw new TypeError('Opportunity must belong to project');
 const keys=Object.keys(values),params=Object.values(values);
 let result;
 if(isNew){
  // A second project for the same inquiry cannot overwrite the original.
  const insert=db.prepare('INSERT INTO '+t+' (id,'+keys.join(',')+') VALUES ('+['id',...keys].map(()=>'?').join(',')+')'+(kind==='projects'?' ON CONFLICT(inquiry_id) DO NOTHING':'')).bind(id,...params);
  result=await db.batch([insert,db.prepare('INSERT INTO crm_events(kind,record_id,stage,action,actor) SELECT ?,id,?,\'create\',? FROM '+t+' WHERE id=?').bind(kind,values.stage,actor.email,id)]);
  return {id,saved:result[0].meta.changes===1};
 }
 result=await db.batch([db.prepare('INSERT INTO crm_events(kind,record_id,stage,action,actor) SELECT ?,id,?,\'update\',? FROM '+t+' WHERE id=? AND revision=?').bind(kind,values.stage,actor.email,id,rev),db.prepare('UPDATE '+t+' SET '+keys.map(k=>k+'=?').join(',')+',revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?').bind(...params,id,rev)]);
 return {id,saved:result[1].meta.changes===1};
}
