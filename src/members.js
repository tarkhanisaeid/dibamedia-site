import {publicNav} from './public-nav.js';
import {esc,checkMedia,listMedia} from './media.js';
import {recordId} from './operations.js';
import {publicCss} from './public-style.js';
import {activityCss} from './activity.js';
const categories={animation:['پویانمایی','Animation'],film:['فیلم و سریال','Film & TV'],game:['بازی','Games'],publishing:['نشر','Publishing'],manufacturing:['تولید محصول','Manufacturing'],distribution:['فروش و توزیع','Distribution'],services:['خدمات خلاق','Creative services'],other:['سایر','Other']};
const states={candidate:'در حال بررسی',active:'عضو تأییدشده',suspended:'تعلیق‌شده'};
const fields={name_fa:['نام عمومی فارسی',180],name_en:['نام عمومی انگلیسی',180],description_fa:['معرفی فارسی',4000],description_en:['معرفی انگلیسی',4000],specialty_fa:['تخصص فارسی',500],specialty_en:['تخصص انگلیسی',500],capacity_fa:['ظرفیت همکاری فارسی',1000],capacity_en:['ظرفیت همکاری انگلیسی',1000],location_fa:['موقعیت عمومی فارسی',180],location_en:['موقعیت عمومی انگلیسی',180],website:['وب‌سایت عمومی HTTPS',1000],logo:['لوگو',36],cover:['تصویر کاور',36]};
const eligible="membership_status='active' AND published IS NOT NULL";
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const select=(k,choices,v,empty='')=>'<select name="'+k+'">'+(empty?'<option value="">'+esc(empty)+'</option>':'')+Object.entries(choices).map(([a,b])=>'<option value="'+esc(a)+'"'+(a===v?' selected':'')+'>'+esc(b)+'</option>').join('')+'</select>';
const cats=i=>Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,v[i]]));
export async function writeMember(db,data,actor,action){
 const id=data.partner_id,rev=Number(data.revision);
 if(!recordId(id)||!/^\d+$/.test(data.revision||'')||!Number.isSafeInteger(rev))throw new TypeError('Invalid revision');
 const old=await db.prepare('SELECT * FROM member_profiles WHERE partner_id=?').bind(id).first();
 if(!await db.prepare('SELECT id FROM crm_partners WHERE id=?').bind(id).first())throw new TypeError('Unknown partner');
 if(old?old.revision!==rev:rev!==0||action!=='save')return {saved:false,id};
 let draft=old?.draft,published=old?.published??null,status=old?.membership_status,slug=old?.slug;
 if(action==='save'){
  slug=data.slug;status=data.membership_status;
  if(typeof slug!=='string'||slug.length>100||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||old&&old.slug!==slug||!Object.hasOwn(states,status)||!Object.hasOwn(categories,data.category))throw new TypeError('Invalid profile');
  if(await db.prepare('SELECT partner_id FROM member_profiles WHERE slug=? AND partner_id<>?').bind(slug,id).first())return {saved:false,id};
  const v={category:data.category};
  for(const [k,[,max]] of Object.entries(fields)){if(typeof data[k]!=='string'||data[k].length>max)throw new TypeError('Invalid '+k);v[k]=data[k].trim();}
  if(v.website){let u;try{u=new URL(v.website);}catch{throw new TypeError('Invalid website');}if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||u.href.length>1000)throw new TypeError('Invalid website');v.website=u.href;}
  await checkMedia(db,[v.logo,v.cover].filter(Boolean));draft=JSON.stringify(v);
  if(status!=='active')published=null;
 }else if(action==='publish'){
  if(status!=='active'||data.confirm!=='yes')throw new TypeError('Approval required');
  const v=JSON.parse(draft);if(!v.name_fa||!v.name_en||!v.description_fa||!v.description_en)throw new TypeError('Incomplete bilingual profile');
  await checkMedia(db,[v.logo,v.cover].filter(Boolean));published=draft;
 }else if(action==='unpublish'){published=null;}else throw new TypeError('Invalid action');
 const write=old?db.prepare('UPDATE member_profiles SET draft=?,published=?,membership_status=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE partner_id=? AND revision=?').bind(draft,published,status,id,rev):db.prepare('INSERT INTO member_profiles(partner_id,slug,membership_status,draft,published,revision) VALUES (?,?,?,?,?,1) ON CONFLICT DO NOTHING').bind(id,slug,status,draft,published);
 const audit=db.prepare('INSERT INTO audit_log(actor,action,target) SELECT ?,?,partner_id FROM member_profiles WHERE partner_id=? AND revision=? AND changes()=1').bind(actor.email,'member_'+action,id,rev+1);
 const out=await db.batch([write,audit]);return {saved:out[0].meta.changes===1,id};
}
export async function memberAdmin(db,actor,params){
 const id=params.get('id');
 if(!id){
  const q=(params.get('q')||'').trim();if(q.length>120)throw new TypeError('Invalid search');
  const {results}=await db.prepare("SELECT c.id,c.title,p.slug,p.membership_status,p.published FROM crm_partners c LEFT JOIN member_profiles p ON p.partner_id=c.id WHERE instr(lower(c.title),lower(?))>0 ORDER BY c.title LIMIT 200").bind(q).all();
  return '<div class="titlebar"><h1>شبکه اعضا و شرکت‌ها</h1><a class="btn" href="/admin/partners">ثبت شریک در CRM</a></div><p>پروفایل عمومی را جدا از اطلاعات خصوصی شرکا مدیریت کنید. فقط اعضای تأییدشده با انتشار صریح نمایش داده می‌شوند.</p><form method="get" action="/admin/members"><label>جست‌وجوی شریک<input name="q" value="'+esc(q)+'" maxlength="120"></label><button>جست‌وجو</button></form><article>'+(!results.length?'<p>شرکتی یافت نشد. ابتدا در بخش شرکا ثبت کنید.</p>':'')+results.map(r=>'<p><a href="/admin/members?id='+esc(r.id)+'">'+esc(r.title)+'</a> — '+esc(states[r.membership_status]||'بدون پروفایل')+' · '+(r.published?'منتشرشده':'غیرعمومی')+'</p>').join('')+'</article>';
 }
 if(!recordId(id))throw new TypeError('Invalid partner');
 const partner=await db.prepare('SELECT title FROM crm_partners WHERE id=?').bind(id).first();if(!partner)throw new TypeError('Unknown partner');
 const r=await db.prepare('SELECT * FROM member_profiles WHERE partner_id=?').bind(id).first(),v=r?JSON.parse(r.draft):{},media=Object.fromEntries((await listMedia(db)).map(x=>[x.id,x.filename]));
 const common=hidden('csrf',actor.csrf)+hidden('partner_id',id)+hidden('revision',r?.revision??0);
 const control=([k,[label,max]])=>'<label>'+label+(['logo','cover'].includes(k)?select(k,media,v[k],'بدون تصویر'):max>=500&&k!=='website'?'<textarea name="'+k+'" maxlength="'+max+'" rows="3" dir="auto">'+esc(v[k])+'</textarea>':'<input name="'+k+'" maxlength="'+max+'" dir="auto" value="'+esc(v[k])+'">')+'</label>';
 const {results:works}=await db.prepare('SELECT id,title_fa,title_en,status FROM ip_catalog WHERE partner_id=? ORDER BY title_fa LIMIT 100').bind(id).all();
 return '<div class="titlebar"><h1>'+esc(partner.title)+'</h1><a href="/admin/members">بازگشت</a></div>'+(params.has('done')?'<p class="notice">تغییرات ذخیره شد.</p>':'')+'<article><form method="post" action="/admin/members/save">'+common+'<h2>پروفایل عمومی مستقل</h2><p>فقط اطلاعات دارای مجوز انتشار را وارد کنید. نشانی پروفایل پس از ثبت ثابت است؛ تعلیق یا بازگشت به بررسی فوراً انتشار را متوقف می‌کند.</p><label>شناسه نشانی<input name="slug" maxlength="100" pattern="[a-z0-9]+(-[a-z0-9]+)*" value="'+esc(r?.slug)+'" '+(r?'readonly':'required')+'></label><label>وضعیت عضویت'+select('membership_status',states,r?.membership_status||'candidate')+'</label><label>حوزه فعالیت'+select('category',cats(0),v.category||'animation')+'</label><div class="crm-fields">'+Object.entries(fields).map(control).join('')+'</div><p><a href="/admin/media" target="_blank" rel="noopener">کتابخانه تصاویر</a></p><button>ذخیره پیش‌نویس و وضعیت عضویت</button></form></article>'+(r?'<article><h2>انتشار عمومی</h2><p>'+(r.published?'نسخه تأییدشده منتشر است.':'پروفایل عمومی نیست.')+'</p><form method="post" action="/admin/members/publish">'+common+'<label><input type="checkbox" name="confirm" value="yes" required> مجوز انتشار اطلاعات و ارتباط آثار منتشرشده با این عضو را تأیید می‌کنم.</label><button>انتشار آخرین پیش‌نویس</button></form><form method="post" action="/admin/members/unpublish">'+common+'<button class="secondary">توقف انتشار</button></form>'+(r.published?'<a href="/members/'+esc(r.slug)+'/" target="_blank" rel="noopener">مشاهده نسخه عمومی</a>':'')+'</article>':'')+'<article><h2>آثار مرتبط در بانک IP</h2><p>ارتباط اثر با شریک از داخل کاتالوگ مدیریت می‌شود. فقط آثار منتشرشده در پروفایل عمومی نمایش داده می‌شوند.</p>'+works.map(w=>'<p><a href="/admin/catalog?id='+esc(w.id)+'">'+esc(w.title_fa||w.title_en)+'</a> — '+(w.status==='published'?'منتشرشده':'غیرعمومی')+'</p>').join('')+'<a href="/admin/catalog">مدیریت آثار</a></article>';
}
export async function memberPage(db,locale,url,slug){
 const en=locale==='en',root=en?'/en/':'/',path=root+'members/',other=(en?'/':'/en/')+'members/',title=en?'Creative companies & members':'شبکه شرکت‌ها و اعضا';
 const photo=(v,k)=>v[k]?'<img class="member-'+k+'" src="/media/'+esc(v[k])+'" alt="'+esc(v['name_'+locale])+'" loading="lazy">':'';
 const label=(v,k)=>esc(v[k+'_'+locale]);
 let body,status=200,heading=title;
 if(slug){
  const r=await db.prepare('SELECT partner_id,slug,published FROM member_profiles WHERE '+eligible+' AND slug=?').bind(slug).first();
  if(!r){status=404;body='<h1>'+(en?'Profile not available':'پروفایل در دسترس نیست')+'</h1>';}
  else{
   const v=JSON.parse(r.published);heading=v['name_'+locale];
   const {results}=await db.prepare("SELECT slug,title_fa,title_en,poster_media_id FROM ip_catalog WHERE partner_id=? AND status='published' ORDER BY updated_at DESC LIMIT 24").bind(r.partner_id).all();
   body='<a href="'+path+'">'+title+'</a><article class="feature member-detail">'+photo(v,'cover')+photo(v,'logo')+'<small>'+esc(categories[v.category]?.[en?1:0])+'</small><h1>'+esc(heading)+'</h1><p>'+label(v,'description')+'</p>'+[['specialty',en?'Specialties':'تخصص‌ها'],['capacity',en?'Collaboration capacity':'ظرفیت همکاری'],['location',en?'Location':'موقعیت']].filter(([k])=>v[k+'_'+locale]).map(([k,l])=>'<h2>'+l+'</h2><p>'+label(v,k)+'</p>').join('')+(v.website?'<p><a href="'+esc(v.website)+'" rel="noopener noreferrer" target="_blank">'+(en?'Official website':'وب‌سایت رسمی')+'</a></p>':'')+'<p><a class="btn" href="'+root+'visitors/buyer/#join">'+(en?'Business enquiry':'درخواست همکاری تجاری')+'</a></p></article>'+(results.length?'<h2>'+(en?'Published works & products':'آثار و محصولات منتشرشده')+'</h2><div class="activity-grid">'+results.map(w=>'<article class="feature">'+(w.poster_media_id?'<img class="member-cover" src="/media/'+esc(w.poster_media_id)+'" alt="">':'')+'<h3><a href="'+root+'catalog/'+esc(w.slug)+'/">'+esc(w['title_'+locale])+'</a></h3></article>').join('')+'</div>':'');
  }
 }else{
  const q=(url.searchParams.get('q')||'').trim(),category=url.searchParams.get('category')||'',page=Number(url.searchParams.get('page')||1);
  if(q.length>120||category&&!Object.hasOwn(categories,category)||!Number.isInteger(page)||page<1||page>10000)throw new TypeError('Invalid filters');
  const args=[],where=[eligible];if(category){where.push("json_extract(published,'$.category')=?");args.push(category);}
  if(q){const keys=['name_fa','name_en','specialty_fa','specialty_en','capacity_fa','capacity_en','location_fa','location_en'];where.push('('+keys.map(k=>"instr(lower(json_extract(published,'$."+k+"')),lower(?))>0").join(' OR ')+')');args.push(...keys.map(()=>q));}
  const {results}=await db.prepare('SELECT slug,published FROM member_profiles WHERE '+where.join(' AND ')+' ORDER BY slug LIMIT 25 OFFSET ?').bind(...args,(page-1)*24).all();
  const href=p=>path+'?'+esc(new URLSearchParams({q,category,page:String(p)}).toString());
  body='<h1>'+title+'</h1><p>'+(en?'Find approved creative companies and their available capabilities.':'شرکت‌ها و اعضای تأییدشده را بر اساس حوزه فعالیت، تخصص و ظرفیت همکاری پیدا کنید.')+'</p><form class="activity-filter" method="get"><label>'+(en?'Search':'جست‌وجو')+'<input name="q" value="'+esc(q)+'" maxlength="120"></label><label>'+(en?'Category':'حوزه فعالیت')+select('category',cats(en?1:0),category,en?'All':'همه')+'</label><button class="btn">'+(en?'Search':'جست‌وجو')+'</button><a href="'+path+'">'+(en?'Clear':'پاک کردن')+'</a></form><div class="activity-grid">'+results.slice(0,24).map(r=>{const v=JSON.parse(r.published);return '<article class="feature company-card">'+photo(v,'cover')+photo(v,'logo')+'<small>'+esc(categories[v.category]?.[en?1:0])+'</small><h2><a href="'+path+esc(r.slug)+'/">'+label(v,'name')+'</a></h2><p>'+label(v,'specialty')+'</p><p>'+label(v,'location')+'</p><a class="btn" href="'+path+esc(r.slug)+'/">'+(en?'View profile':'مشاهده پروفایل')+'</a></article>';}).join('')+'</div>'+(!results.length?'<p>'+(en?'No published member profiles match these filters.':'هنوز پروفایل منتشرشده‌ای مطابق این شرایط وجود ندارد.')+'</p>':'')+'<p>'+(page>1?'<a class="btn" href="'+href(page-1)+'">'+(en?'Previous':'قبلی')+'</a> ':'')+(results.length>24?'<a class="btn" href="'+href(page+1)+'">'+(en?'Next':'بعدی')+'</a>':'')+'</p><a class="btn secondary" href="'+root+'membership/">'+(en?'Explore collaboration':'مسیر عضویت و همکاری')+'</a>';
 }
 return new Response('<!doctype html><html lang="'+locale+'" dir="'+(en?'ltr':'rtl')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(heading)+' | Diba Media</title><style>'+publicCss+activityCss+'.company-card{display:flex;flex-direction:column;align-items:start;gap:8px;padding:16px;border-radius:18px}.company-card .member-cover{aspect-ratio:16/8;max-height:160px}.company-card .member-logo{margin-top:4px}.company-card h2{margin-top:4px}.company-card p{margin:0;overflow-wrap:anywhere}.company-card .btn{margin-top:auto;width:100%}.company-card small{color:#087b6b;font-weight:700}.member-logo{width:88px;height:88px;object-fit:contain;background:white;border-radius:10px}.member-cover{width:100%;max-height:340px;aspect-ratio:16/9;object-fit:cover;border-radius:10px}.member-detail{max-width:1000px;margin:20px auto;padding:clamp(16px,3vw,32px);border-radius:20px}.member-detail h2{border-top:1px solid #dce6e3;padding-top:18px;margin-top:24px}.member-detail .member-cover{max-height:300px}.member-detail .member-logo{border:1px solid #dce6e3;margin-top:12px}.member-detail p{white-space:pre-wrap;overflow-wrap:anywhere}.activity-grid .feature h2{font-size:1.4rem}</style></head><body>'+publicNav(locale,'members',other+(slug?esc(slug)+'/':''))+'<main class="section"><div class="wrap">'+body+'</div></main></body></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
}
