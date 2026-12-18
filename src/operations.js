import {validOrigin} from './auth.js';
import {esc,checkMedia} from './media.js';
import {readActivities,kinds} from './activity.js';
export const stages={new:'تازه ثبت‌شده',review:'در حال بررسی',qualified:'آماده پیگیری',negotiation:'در حال مذاکره',closed:'مختومه',declined:'عدم تناسب'};
export const markets={domestic:'بازار داخلی',international:'بازار بین‌المللی',both:'هر دو بازار',unsure:'نیازمند بررسی'};
export const marketEn={domestic:'Domestic market',international:'International market',both:'Both markets',unsure:'Needs assessment'};
export const assets={animation:'پویانمایی و فیلم',publishing:'نشر و کتاب',game:'بازی و محتوای تعاملی',character:'شخصیت و برند',product:'محصول فرهنگی',service:'خدمات تولید',other:'سایر'};
export const assetsEn={animation:'Animation & film',publishing:'Publishing & books',game:'Games & interactive content',character:'Character & brand',product:'Cultural products',service:'Production services',other:'Other'};
export const services={strategy:'راهبرد تجاری',product:'توسعه محصول و برند',sales:'فروش و توزیع',license:'مجوز IP',partner:'همکاری و سرمایه‌گذاری',assessment:'ارزیابی اولیه'};
export const servicesEn={strategy:'Commercial strategy',product:'Product & brand development',sales:'Sales & distribution',license:'IP licensing',partner:'Partnership & investment',assessment:'Initial assessment'};
export const rights={owner:'مالک یا صاحب اختیار',partner:'نماینده یا شریک',unclear:'در دست بررسی'};
export const rightsEn={owner:'Rights holder',partner:'Representative or partner',unclear:'Under review'};
const valid=(obj,key)=>typeof key==='string'&&Object.hasOwn(obj,key);
export const recordId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
const keyText=(data,key,max,min=0)=>{const value=data[key];if(typeof value!=='string'||value.length>max||value.trim().length<min)throw new TypeError('Invalid '+key);return value.trim();};
export async function boundedForm(request,limit=16000){
 if(!validOrigin(request)||!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))throw new TypeError('Invalid origin or form type');
 const declared=request.headers.get('Content-Length');if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw new TypeError('Too large');
 const reader=request.body?.getReader();if(!reader)throw new TypeError('Missing form');
 const dec=new TextDecoder('utf-8',{fatal:true});let size=0,body='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new TypeError('Too large');}body+=dec.decode(value,{stream:true});}body+=dec.decode();}finally{reader.releaseLock();}
 const data=Object.create(null);for(const [k,v] of new URLSearchParams(body)){if(Object.hasOwn(data,k))throw new TypeError('Duplicate field');data[k]=v;}return data;
}
async function fingerprint(request,key,day){
 // Store only a daily keyed digest, not an IP address or user-agent.
 const enc=new TextEncoder(),hmac=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const buf=await crypto.subtle.sign('HMAC',hmac,enc.encode('dibamedia-intake-v1:'+day+':'+(request.headers.get('CF-Connecting-IP')||'unknown')));
 return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function submitInquiry(request,env){
 const data=await boundedForm(request,64000),locale=data.locale==='en'?'en':'fa';
 if(data.website)return {ok:false,status:400,locale};
 if(data.consent!=='yes'||!valid(markets,data.market)||!valid(assets,data.asset)||!valid(services,data.service)||!valid(rights,data.rights))throw new TypeError('Missing consent or category');
 const name=keyText(data,'name',120,2),organization=keyText(data,'organization',160),email=keyText(data,'email',254,3),phone=keyText(data,'phone',40),descriptionRaw=keyText(data,'description',3500,12);
 const membership=data.membership_type!==undefined;
 const membershipType=membership?keyText(data,'membership_type',20,1):'';
 if(membership&&!['network','project','governance'].includes(membershipType))throw new TypeError('Invalid membership type');
 const membershipFields=membership?['legal_identity','representative','capabilities','contribution'].map((k,i)=>keyText(data,k,i===2?2000:500,i===3?0:1)):[];
 const visitor=data.visitor||'general';
 const roles={owner:'صاحب اثر',project:'صاحب پروژه',investor:'سرمایه‌گذار',manufacturer:'تولیدکننده',buyer:'خریدار محتوا',brand:'برند یا سفارش‌دهنده',partner:'شریک تجاری',institution:'نهاد',expert:'متخصص',general:'عمومی'};
 if(!valid(roles,visitor))throw new TypeError('Invalid visitor');
 const description='[نوع مراجعه‌کننده: '+roles[visitor]+']\n'+(visitor==='general'?'':keyText(data,'detail0',300,1)+'\n'+keyText(data,'detail1',300,1)+'\n\n')+descriptionRaw;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new TypeError('Invalid email');
 if(!env.CMS_ADMIN_KEY||!env.CMS_DB)return {ok:false,status:503,locale};
 const db=env.CMS_DB,id=crypto.randomUUID(),day=new Date().toISOString().slice(0,10),digest=await fingerprint(request,env.CMS_ADMIN_KEY,day);
 // Guard the insert inside the transaction. The rate row increments only for the
 // accepted inquiry, so concurrent requests cannot circumvent the limit.
 const result=await db.batch([
 db.prepare("DELETE FROM inquiry_rate WHERE day < date('now','-2 day')"),
 db.prepare("INSERT INTO inquiries(id,locale,name,organization,email,phone,asset,market,service,rights,description) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE COALESCE((SELECT count FROM inquiry_rate WHERE day=? AND fingerprint=?),0)<5 AND COALESCE((SELECT SUM(count) FROM inquiry_rate WHERE day=?),0)<200").bind(id,locale,name,organization,email,phone,data.asset,data.market,data.service,data.rights,description,day,digest,day),
 db.prepare("INSERT INTO inquiry_rate(day,fingerprint,count) SELECT ?,?,1 WHERE EXISTS(SELECT 1 FROM inquiries WHERE id=?) ON CONFLICT(day,fingerprint) DO UPDATE SET count=count+1").bind(day,digest,id),
 db.prepare("INSERT INTO inquiry_events(inquiry_id,status,actor) SELECT id,'new','website' FROM inquiries WHERE id=?").bind(id),
 ...(membership?[db.prepare("INSERT INTO membership_applications(inquiry_id,requested_type,legal_identity,representative,capabilities,contribution) SELECT id,?,?,?,?,? FROM inquiries WHERE id=?").bind(membershipType,...membershipFields,id)]:[])
 ]);
 return result[1].meta.changes===1?{ok:true,status:201,locale,id}:{ok:false,status:429,locale};
}
export async function inquiryStats(db){
 const {results}=await db.prepare('SELECT status,COUNT(*) AS n FROM inquiries GROUP BY status').all();
 return Object.fromEntries(Object.keys(stages).map(k=>[k,Number(results.find(x=>x.status===k)?.n||0)]));
}
export const inquiryPriorities={normal:'عادی',high:'زیاد',urgent:'فوری',low:'کم'};
export function inquiryWork(notes){
 const raw=String(notes||'');
 if(!raw.startsWith('DIBA-WORK-V1\n'))return {owner:'',priority:'normal',due:'',next:'',notes:raw};
 try{const end=raw.indexOf('\n',13),m=JSON.parse(raw.slice(13,end));return {owner:String(m.owner||''),priority:valid(inquiryPriorities,m.priority)?m.priority:'normal',due:String(m.due||''),next:String(m.next||''),notes:raw.slice(end+1)};}catch{return {owner:'',priority:'normal',due:'',next:'',notes:raw};}
}
export async function updateInquiry(db,data,actor){
 if(!recordId(data.id)||!valid(stages,data.status)||!/^(0|[1-9]\d*)$/.test(data.revision||'')||!Number.isSafeInteger(Number(data.revision)))throw new TypeError('Invalid inquiry');
 const plain=keyText(data,'notes',6000),rev=Number(data.revision);
 // Older open admin forms can update status without erasing newly assigned work.
 const fields=['work_owner','work_priority','work_due','work_next'];
 if(fields.every(k=>!Object.hasOwn(data,k))){
  const existing=await db.prepare('SELECT notes FROM inquiries WHERE id=? AND revision=?').bind(data.id,rev).first();
  if(!existing)return false;
  const previous=inquiryWork(existing.notes);
  data={...data,work_owner:previous.owner,work_priority:previous.priority,work_due:previous.due,work_next:previous.next};
 }
 const owner=keyText(data,'work_owner',120),priority=data.work_priority,due=keyText(data,'work_due',10),next=keyText(data,'work_next',300);
 if(!valid(inquiryPriorities,priority)|| (due&&(!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(due).toISOString().slice(0,10)!==due)))throw new TypeError('Invalid work details');
 const notes='DIBA-WORK-V1\n'+JSON.stringify({owner,priority,due,next})+'\n'+plain;
 const results=await db.batch([
 db.prepare('INSERT INTO inquiry_events(inquiry_id,status,actor) SELECT id,?,? FROM inquiries WHERE id=? AND revision=?').bind(data.status,actor.email,data.id,rev),
 db.prepare('UPDATE inquiries SET status=?,notes=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?').bind(data.status,notes,data.id,rev)
 ]);
 return results[1].meta.changes===1;
}
export async function publicUpdates(db,locale='fa'){
 if(!db)return [];
 try{return (await readActivities(db,locale,{limit:6})).items;}catch{return [];}
}
export function validateUpdate(data){
 const optional=(key,max)=>data[key]===undefined?'':keyText(data,key,max);
 const kind=optional('kind',20)||'news',audience=optional('audience',10)||'both';
 if(!Object.hasOwn(kinds,kind)||!['both','fa','en'].includes(audience))throw new TypeError('Invalid update category');
 const event_date=optional('event_date',10),visible_from=optional('visible_from',16),image=optional('image',36);
 if(event_date&&(!/^\d{4}-\d{2}-\d{2}$/.test(event_date)||!Number.isFinite(Date.parse(event_date))||new Date(event_date).toISOString().slice(0,10)!==event_date))throw new TypeError('Invalid event date');
 if(visible_from&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(visible_from)||!Number.isFinite(Date.parse(visible_from+'Z'))||new Date(visible_from+'Z').toISOString().slice(0,16)!==visible_from))throw new TypeError('Invalid publication time');
 let link=optional('link',1000);
 if(link){let u;try{u=new URL(link);}catch{throw new TypeError('Invalid link');}if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.'))throw new TypeError('Invalid link');link=u.href;}
 const result={kind,audience,event_date,visible_from,image,link};
 for(const lang of ['fa','en']){
  const required=audience==='both'||audience===lang;
  result[lang]={title:keyText(data,'title_'+lang,180,required?2:0),body:keyText(data,'body_'+lang,3500,required?5:0),location:optional('location_'+lang,180)};
 }
 return result;
}
export async function writeUpdate(db,data,actor,action){
 const id=data.id||crypto.randomUUID(),rev=Number(data.revision);
 if(!recordId(id)||!/^(0|[1-9]\d*)$/.test(data.revision||'')||!Number.isSafeInteger(rev))throw new TypeError('Invalid update');
 let statements=[];
 if(action==='save'){
  const value=validateUpdate(data);await checkMedia(db,value.image?[value.image]:[]);const draft=JSON.stringify(value);
  if(!data.id){statements.push(db.prepare('INSERT INTO site_updates(id,draft) VALUES(?,?)').bind(id,draft));}
  else statements.push(db.prepare('UPDATE site_updates SET draft=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?').bind(draft,id,rev));
 }else if(action==='publish'){
  statements.push(db.prepare('UPDATE site_updates SET published=draft,published_at=CURRENT_TIMESTAMP,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?').bind(id,rev));
 }else if(action==='unpublish'){
  statements.push(db.prepare('UPDATE site_updates SET published=NULL,published_at=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?').bind(id,rev));
 }else throw new TypeError('Invalid action');
 const result=await db.batch(statements);return {id,saved:result[0].meta.changes===1};
}
