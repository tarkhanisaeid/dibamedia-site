import {publicNav} from './public-nav.js';
import {esc,checkMedia,listMedia} from './media.js';
import {recordId} from './operations.js';
import {publicCss} from './public-style.js';
const enums={
 category:{animation:['پویانمایی','Animation'],game:['بازی','Games'],character:['شخصیت و برند','Character IP'],film:['فیلم و سریال','Film & TV'],publishing:['نشر','Publishing'],merchandise:['محصولات جانبی','Merchandise'],other:['سایر','Other']},
 audience:{preschool:['خردسال','Preschool'],children:['کودک','Children'],teens:['نوجوان','Teens'],family:['خانواده','Family'],adult:['بزرگسال','Adult'],all:['همه سنین','All ages']},
 readiness:{concept:['ایده','Concept'],development:['در حال توسعه','Development'],production:['در تولید','Production'],complete:['آماده عرضه','Available']},
 markets:{domestic:['داخلی','Domestic'],international:['بین‌المللی','International'],both:['داخلی و بین‌المللی','Both']},
 cooperation:{sales:['فروش و توزیع','Sales & distribution'],licensing:['مجوز بهره‌برداری','Licensing'],coproduction:['تولید مشترک','Co-production'],investment:['سرمایه‌گذاری','Investment'],product:['توسعه محصول','Product development'],other:['سایر','Other']},
 status:{draft:['پیش‌نویس','Draft'],published:['منتشرشده','Published'],archived:['بایگانی','Archived']}
};
const labels={slug:['شناسه نشانی','URL slug'],title_fa:['عنوان فارسی','Persian title'],title_en:['عنوان انگلیسی','English title'],description_fa:['معرفی فارسی','Persian description'],description_en:['معرفی انگلیسی','English description'],category:['نوع اثر','Category'],genre:['ژانر','Genre'],audience:['مخاطب','Audience'],readiness:['مرحله تولید','Readiness'],rights_fa:['حقوق قابل عرضه (فارسی)','Available rights (FA)'],rights_en:['حقوق قابل عرضه (انگلیسی)','Available rights (EN)'],markets:['بازار هدف','Market'],cooperation:['مدل همکاری','Cooperation'],status:['وضعیت انتشار','Publication status'],poster_media_id:['پوستر','Poster'],partner_id:['شریک / مالک (داخلی)','Partner (private)'],project_id:['پروژه مرتبط (داخلی)','Project (private)'],internal_notes:['یادداشت محرمانه','Internal notes'],restricted_dossier:['پرونده محدود (فقط مدیر)','Restricted dossier']};
const galleryKeys=['gallery_1','gallery_2','gallery_3','gallery_4'];
Object.assign(labels,{owner_fa:['نام عمومی صاحب حقوق (فارسی)','Public rights holder (FA)'],owner_en:['نام عمومی صاحب حقوق (انگلیسی)','Public rights holder (EN)'],format_fa:['قالب و مدت اثر (فارسی)','Format & duration (FA)'],format_en:['قالب و مدت اثر (انگلیسی)','Format & duration (EN)'],languages_fa:['زبان‌های موجود (فارسی)','Available languages (FA)'],languages_en:['زبان‌های موجود (انگلیسی)','Available languages (EN)'],trailer_url:['نشانی HTTPS تیزر عمومی','Public trailer URL'],deck_url:['نشانی HTTPS پرونده یا Pitch Deck عمومی','Public sales dossier URL'],parent_ip_id:['IP مادر / اثر اصلی','Parent IP']});
for(const [i,k] of galleryKeys.entries()) labels[k]=['تصویر گالری '+(i+1),'Gallery image '+(i+1)];
const dossierLimits={owner_fa:180,owner_en:180,format_fa:180,format_en:180,languages_fa:180,languages_en:180,trailer_url:1000,deck_url:1000,gallery_1:36,gallery_2:36,gallery_3:36,gallery_4:36,parent_ip_id:36};
const limits={...dossierLimits,slug:100,title_fa:180,title_en:180,description_fa:4000,description_en:4000,category:30,genre:100,audience:30,readiness:30,rights_fa:1500,rights_en:1500,markets:30,cooperation:30,status:30,poster_media_id:36,partner_id:36,project_id:36,internal_notes:4000,restricted_dossier:4000};
const privateKeys=['internal_notes','restricted_dossier'];
const keys=Object.keys(limits).filter(k=>!privateKeys.includes(k));
const select=(name,choices,current,empty='')=>'<select name="'+name+'">'+(empty?'<option value="">'+esc(empty)+'</option>':'')+Object.entries(choices).map(([k,v])=>'<option value="'+esc(k)+'"'+(k===current?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
const localized=(k,i)=>Object.fromEntries(Object.entries(enums[k]).map(([v,l])=>[v,l[i]]));
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const publicFields='id,slug,title_fa,title_en,description_fa,description_en,category,genre,audience,readiness,rights_fa,rights_en,markets,cooperation,poster_media_id,'+Object.keys(dossierLimits).join(',');
const filterKeys=['category','audience','readiness','markets','cooperation'];
export async function saveCatalog(db,data,actor){
 const id=data.id||crypto.randomUUID(),rev=Number(data.revision),isNew=!data.id;
 if(!recordId(id)||!/^\d+$/.test(data.revision||'')||!Number.isSafeInteger(rev)||(isNew&&rev!==0))throw new TypeError('Invalid revision');
 const v={};
 for(const [k,max] of Object.entries(limits)){
  if(typeof data[k]!=='string'||data[k].length>max)throw new TypeError('Invalid '+k);
  v[k]=data[k].trim();
  if(enums[k]&&!(Object.hasOwn(enums[k],v[k])||(!['status','category'].includes(k)&&!v[k])))throw new TypeError('Invalid '+k);
 }
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.slug)||!v.title_fa&&!v.title_en)throw new TypeError('Invalid title or slug');
 if(v.status==='published'&&(!v.title_fa||!v.title_en||!v.description_fa||!v.description_en))throw new TypeError('Incomplete public copy');
 for(const k of ['trailer_url','deck_url']){
  if(!v[k])continue;
  let link;try{link=new URL(v[k]);}catch{throw new TypeError('Invalid public URL');}
  if(link.protocol!=='https:'||link.username||link.password||!link.hostname.includes('.'))throw new TypeError('Invalid public URL');
  v[k]=link.href;if(v[k].length>limits[k])throw new TypeError('Invalid public URL');
 }
 if(v.parent_ip_id){
  if(!recordId(v.parent_ip_id)||v.parent_ip_id===id)throw new TypeError('Invalid parent IP');
  const parent=await db.prepare('SELECT parent_ip_id FROM ip_catalog WHERE id=?').bind(v.parent_ip_id).first();
  if(!parent||parent.parent_ip_id)throw new TypeError('Choose a root IP');
  if(await db.prepare('SELECT id FROM ip_catalog WHERE parent_ip_id=? LIMIT 1').bind(id).first())throw new TypeError('An IP with products cannot become a child');
 }
 await checkMedia(db,[v.poster_media_id,...galleryKeys.map(k=>v[k])].filter(Boolean));
 for(const [k,t] of [['partner_id','crm_partners'],['project_id','crm_projects']]){
  if(v[k]&&(!recordId(v[k])||!await db.prepare('SELECT id FROM '+t+' WHERE id=?').bind(v[k]).first()))throw new TypeError('Invalid relation');
 }
 for(const k of ['partner_id','project_id','poster_media_id','parent_ip_id',...galleryKeys])v[k]=v[k]||null;
 const dupe=await db.prepare('SELECT id FROM ip_catalog WHERE slug=? AND id<>?').bind(v.slug,id).first();
 if(dupe)return {id,saved:false};
 const params=keys.map(k=>v[k]);
 if(isNew){
  const result=await db.batch([
   db.prepare('INSERT INTO ip_catalog(id,'+keys.join(',')+') VALUES ('+['id',...keys].map(()=>'?').join(',')+')').bind(id,...params),
   db.prepare('INSERT INTO ip_catalog_private(ip_id,internal_notes,restricted_dossier) VALUES (?,?,?)').bind(id,v.internal_notes,v.restricted_dossier),
   db.prepare("INSERT INTO audit_log(actor,action,target) VALUES (?,'ip_create',?)").bind(actor.email,id)
  ]);return {id,saved:result[0].meta.changes===1};
 }
 const result=await db.batch([
  db.prepare('INSERT INTO ip_catalog_private(ip_id,internal_notes,restricted_dossier) SELECT id,?,? FROM ip_catalog WHERE id=? AND revision=? ON CONFLICT(ip_id) DO UPDATE SET internal_notes=excluded.internal_notes,restricted_dossier=excluded.restricted_dossier').bind(v.internal_notes,v.restricted_dossier,id,rev),
  db.prepare("INSERT INTO audit_log(actor,action,target) SELECT ?,'ip_update',id FROM ip_catalog WHERE id=? AND revision=?").bind(actor.email,id,rev),
  db.prepare('UPDATE ip_catalog SET '+keys.map(k=>k+'=?').join(',')+',revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?').bind(...params,id,rev)
 ]);
 return {id,saved:result[2].meta.changes===1};
}
function filters(params,admin=false){
 const q=(params.get('q')||'').trim(),page=Number(params.get('page')||1),where=[],args=[];
 if(q.length>120||!Number.isInteger(page)||page<1||page>10000)throw new TypeError('Invalid filters');
 if(q){where.push('(instr(lower(title_fa),lower(?))>0 OR instr(lower(title_en),lower(?))>0 OR instr(lower(genre),lower(?))>0 OR instr(lower(rights_fa),lower(?))>0 OR instr(lower(rights_en),lower(?))>0)');args.push(q,q,q,q,q);}
 const values={q};
 for(const k of [...filterKeys,...(admin?['status']:[])]){
  const value=params.get(k)||'';if(value&&!Object.hasOwn(enums[k],value))throw new TypeError('Invalid filter');
  values[k]=value;if(value){where.push(k+'=?');args.push(value);}
 }
 return {where,args,values,page};
}
const filterForm=(f,i,path,admin=false)=>'<form method="get" action="'+path+'" class="catalog-filter"><label>'+ (i?'Search title, genre or rights':'جست‌وجوی عنوان، ژانر یا حقوق')+'<input name="q" maxlength="120" value="'+esc(f.values.q)+'"></label>'+[...filterKeys,...(admin?['status']:[])].map(k=>'<label>'+labels[k][i]+select(k,localized(k,i),f.values[k],i?'Any':'همه')+'</label>').join('')+'<button class="btn">'+(i?'Search':'جست‌وجو')+'</button><a href="'+path+'">'+(i?'Clear':'پاک کردن فیلترها')+'</a></form>';
function pagination(f,more,path,i){const url=p=>path+'?'+esc(new URLSearchParams({...f.values,page:String(p)}).toString());return '<div class="actions" style="margin-top:20px">'+(f.page>1?'<a class="btn" href="'+url(f.page-1)+'">'+(i?'Previous':'قبلی')+'</a> ':'')+(more?'<a class="btn" href="'+url(f.page+1)+'">'+(i?'Next':'بعدی')+'</a>':'')+'</div>';}
export async function catalogAdmin(db,actor,params){
 const id=params.get('id');
 if(id){
  if(id!=='new'&&!recordId(id))throw new TypeError('Invalid id');
  const r=id==='new'?{status:'draft',category:'animation'}:await db.prepare('SELECT c.*,p.internal_notes,p.restricted_dossier FROM ip_catalog c LEFT JOIN ip_catalog_private p ON p.ip_id=c.id WHERE c.id=?').bind(id).first();
  if(!r)return '<h1>اثر پیدا نشد</h1><a href="/admin/catalog">بازگشت</a>';
  const media=await listMedia(db),imageChoices=Object.fromEntries(media.map(m=>[m.id,m.filename])),relations={poster_media_id:imageChoices,partner_id:{},project_id:{},parent_ip_id:{}};
  for(const k of galleryKeys)relations[k]=imageChoices;
  const parents=await db.prepare('SELECT id,title_fa,title_en FROM ip_catalog WHERE parent_ip_id IS NULL AND id<>? ORDER BY title_fa LIMIT 500').bind(id).all();
  relations.parent_ip_id=Object.fromEntries(parents.results.map(x=>[x.id,x.title_fa||x.title_en]));
  if(r.parent_ip_id&&!Object.hasOwn(relations.parent_ip_id,r.parent_ip_id)){const x=await db.prepare('SELECT title_fa,title_en FROM ip_catalog WHERE id=?').bind(r.parent_ip_id).first();if(x)relations.parent_ip_id[r.parent_ip_id]=x.title_fa||x.title_en;}
  for(const [k,t] of [['partner_id','crm_partners'],['project_id','crm_projects']]){
   const {results}=await db.prepare('SELECT id,title FROM '+t+' ORDER BY title LIMIT 500').all();relations[k]=Object.fromEntries(results.map(x=>[x.id,x.title]));
   if(r[k]&&!Object.hasOwn(relations[k],r[k])){const x=await db.prepare('SELECT title FROM '+t+' WHERE id=?').bind(r[k]).first();if(x)relations[k][r[k]]=x.title;}
  }
  const control=k=>'<div class="field"><label>'+labels[k][0]+(enums[k]?select(k,localized(k,0),r[k],['category','status'].includes(k)?'':'نامشخص'):relations[k]?select(k,relations[k],r[k],'بدون انتخاب'):limits[k]>=1500?'<textarea name="'+k+'" maxlength="'+limits[k]+'" rows="4" dir="auto">'+esc(r[k])+'</textarea>':'<input name="'+k+'" maxlength="'+limits[k]+'" dir="auto" value="'+esc(r[k])+'"'+(k==='slug'?' required pattern="[a-z0-9]+(-[a-z0-9]+)*"':'')+'>')+'</label></div>';
  return '<div class="titlebar"><h1>'+esc(id==='new'?'ثبت IP یا محصول':r.title_fa||r.title_en)+'</h1><a class="btn secondary" href="/admin/catalog">بازگشت</a></div>'+(params.get('done')?'<p class="notice">ذخیره شد.</p>':'')+'<article><form method="post" action="/admin/catalog/save">'+hidden('csrf',actor.csrf)+hidden('id',id==='new'?'':id)+hidden('revision',r.revision??0)+'<h2>اطلاعات قابل انتشار</h2><div class="crm-fields">'+keys.filter(k=>!['status','partner_id','project_id',...Object.keys(dossierLimits)].includes(k)).map(control).join('')+'</div>'+(r.poster_media_id?'<img src="/admin/media/file/'+esc(r.poster_media_id)+'" alt="پوستر فعلی" style="width:160px;max-width:100%">':'')+'<h2>پرونده تجاری عمومی و رسانه‌ها</h2><p>نام صاحب حقوق و لینک‌های تجاری فقط با اجازه انتشار وارد شوند. لینک‌ها در صفحه عمومی باز می‌شوند؛ اسناد محرمانه را اینجا قرار ندهید.</p><div class="crm-fields">'+Object.keys(dossierLimits).map(control).join('')+'</div><div style="display:flex;flex-wrap:wrap;gap:8px">'+galleryKeys.filter(k=>r[k]).map(k=>'<img src="/admin/media/file/'+esc(r[k])+'" alt="تصویر گالری" style="width:100px;height:70px;object-fit:cover">').join('')+'</div><p><a href="/admin/media" target="_blank" rel="noopener">بارگذاری تصویر جدید در کتابخانه (سپس بازخوانی فرم)</a></p><h2>اطلاعات فقط مدیر</h2><div class="crm-fields">'+['partner_id','project_id',...privateKeys].map(control).join('')+'</div><h2>کنترل انتشار</h2><p>فقط وضعیت منتشرشده به معنی نمایش عمومی اطلاعات بخش اول و پوستر است. اطلاعات محرمانه منتشر نمی‌شود. تغییرات اثری که در وضعیت منتشرشده ذخیره شود بلافاصله عمومی خواهد بود.</p>'+control('status')+'<button>ذخیره تغییرات</button></form></article>';
 }
 const f=filters(params,true),{results}=await db.prepare('SELECT id,title_fa,title_en,category,status,updated_at FROM ip_catalog'+(f.where.length?' WHERE '+f.where.join(' AND '):'')+' ORDER BY updated_at DESC,id LIMIT 31 OFFSET ?').bind(...f.args,(f.page-1)*30).all();
 const rows=results.slice(0,30).map(r=>'<tr><td><a href="/admin/catalog?id='+esc(r.id)+'">'+esc(r.title_fa||r.title_en)+'</a></td><td>'+esc(enums.category[r.category]?.[0])+'</td><td>'+esc(enums.status[r.status]?.[0])+'</td><td>'+esc(r.updated_at)+'</td></tr>').join('');
 return '<div class="titlebar"><div><h1>بانک IP و محصولات</h1><p>مدیریت کاتالوگ فارسی و انگلیسی</p></div><a class="btn" href="/admin/catalog?id=new">+ ثبت اثر</a></div><article>'+filterForm(f,0,'/admin/catalog',true)+(rows?'<div class="table-scroll"><table><thead><tr><th>عنوان</th><th>نوع</th><th>وضعیت</th><th>آخرین تغییر</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="empty">اثری با این شرایط ثبت نشده است.</div>')+pagination(f,results.length>30,'/admin/catalog',0)+'</article>';
}
export async function catalogPage(db,locale,url,slug){
 const i=locale==='en'?1:0,root=i?'/en/':'/',path=root+'catalog/',other=i?'/catalog/':'/en/catalog/',title=i?'Creative IP & products':'کاتالوگ آثار و محصولات';
 const tag=(k,v)=>esc(enums[k]?.[v]?.[i]||v||'');
 const img=r=>r.poster_media_id?'<img class="catalog-poster" src="/media/'+esc(r.poster_media_id)+'" alt="'+esc(r['title_'+locale])+'" loading="lazy">':'';
 const detail=r=>path+encodeURIComponent(r.slug)+'/';
 const meta=r=>filterKeys.map(k=>r[k]?'<div><small>'+labels[k][i]+'</small><strong>'+tag(k,r[k])+'</strong></div>':'').join('')+(r.genre?'<div><small>'+labels.genre[i]+'</small><strong>'+esc(r.genre)+'</strong></div>':'');
 let body,status=200;
 if(slug){
  const r=await db.prepare('SELECT '+publicFields+" FROM ip_catalog WHERE status='published' AND slug=?").bind(slug).first();
  if(!r){status=404;body='<h1>'+(i?'Title not available':'این اثر در دسترس نیست')+'</h1><a href="'+path+'">'+title+'</a>';}
  else{
   const member=await db.prepare("SELECT p.slug,p.published FROM member_profiles p JOIN ip_catalog c ON c.partner_id=p.partner_id WHERE c.id=? AND p.membership_status='active' AND p.published IS NOT NULL").bind(r.id).first();
   const gallery=galleryKeys.filter(k=>r[k]).map(k=>'<a href="/media/'+esc(r[k])+'" target="_blank" rel="noopener"><img src="/media/'+esc(r[k])+'" alt="'+esc(r['title_'+locale])+'" loading="lazy"></a>').join('');
   const facts=['owner','format','languages'].map(k=>r[k+'_'+locale]?'<div><small>'+labels[k+'_'+locale][i]+'</small><strong>'+esc(r[k+'_'+locale])+'</strong></div>':'').join('');
   const mediaLinks=[['trailer_url',i?'Watch trailer':'مشاهده تیزر'],['deck_url',i?'View sales dossier':'مشاهده پرونده تجاری']].filter(([k])=>r[k]).map(([k,label])=>'<a class="btn secondary" href="'+esc(r[k])+'" target="_blank" rel="noopener noreferrer">'+label+'</a>').join(' ');
   const {results:related}=await db.prepare('SELECT '+publicFields+" FROM ip_catalog WHERE status='published' AND id<>? AND (id=? OR parent_ip_id=?) ORDER BY updated_at DESC LIMIT 12").bind(r.id,r.parent_ip_id||r.id,r.parent_ip_id||r.id).all();
   body='<a href="'+path+'">'+(i?'All works':'همه آثار')+'</a><div class="catalog-detail'+(r.poster_media_id?'':' no-poster')+'">'+img(r)+'<div><h1>'+esc(r['title_'+locale])+'</h1><p>'+esc(r['description_'+locale])+'</p><div class="catalog-meta">'+meta(r)+facts+'</div>'+(member?'<p><a href="'+root+'members/'+esc(member.slug)+'/">'+esc(JSON.parse(member.published)['name_'+locale])+'</a></p>':'')+'<h2>'+(i?'Available rights':'حقوق قابل عرضه')+'</h2><p>'+esc(r['rights_'+locale]||(i?'Contact us for details.':'برای اطلاع از جزئیات درخواست همکاری ثبت کنید.'))+'</p><div class="catalog-actions"><a class="btn" href="'+root+'visitors/buyer/?ip='+encodeURIComponent(r.slug)+'#join">'+(i?'Enquire about this title':'درخواست مذاکره درباره اثر')+'</a>'+mediaLinks+' <a class="btn secondary" href="/buyer/?lang='+locale+'&amp;ip='+encodeURIComponent(r.slug)+'">'+(i?'Buyer workspace':'پنل خریداران')+'</a></div></div></div>'+(gallery?'<section><h2>'+(i?'Gallery':'گالری تصاویر')+'</h2><div class="catalog-gallery">'+gallery+'</div></section>':'')+(related.length?'<section><h2>'+(i?'Related IP & products':'IP و محصولات مرتبط')+'</h2><div class="catalog-grid">'+related.map(x=>'<article class="feature">'+img(x)+'<h3><a href="'+detail(x)+'">'+esc(x['title_'+locale])+'</a></h3><small>'+tag('category',x.category)+'</small></article>').join('')+'</div></section>':'');
  }
 }else{
  const f=filters(url.searchParams),{results}=await db.prepare('SELECT '+publicFields+" FROM ip_catalog WHERE status='published'"+(f.where.length?' AND '+f.where.join(' AND '):'')+' ORDER BY updated_at DESC,id LIMIT 25 OFFSET ?').bind(...f.args,(f.page-1)*24).all();
  body='<h1>'+title+'</h1><p>'+(i?'Explore published creative works and commercial opportunities.':'آثار منتشرشده را بر اساس مخاطب، حقوق و نیاز تجاری بررسی کنید.')+'</p>'+ '<details class="market-filters"'+(Object.values(f.values).some(Boolean)?' open':'')+'><summary>'+(i?'Search & filter works':'جست‌وجو و فیلتر آثار')+'</summary>'+filterForm(f,i,path)+'</details><div class="catalog-grid">'+results.slice(0,24).map(r=>'<article class="feature market-card">'+img(r)+'<small>'+tag('category',r.category)+'</small><h2><a href="'+detail(r)+'">'+esc(r['title_'+locale])+'</a></h2><p>'+esc(r['description_'+locale].slice(0,220))+'</p><div class="catalog-meta">'+meta(r)+'</div><a class="btn" href="'+detail(r)+'">'+(i?'View details':'مشاهده جزئیات')+'</a></article>').join('')+'</div>'+(results.length?'':'<p>'+(i?'No published works match these filters.':'هنوز اثر منتشرشده‌ای مطابق این شرایط وجود ندارد.')+'</p>')+pagination(f,results.length>24,path,i);
 }
 const css='.market-filters{margin:20px 0}.market-filters summary{cursor:pointer;font-weight:700;padding:14px 18px;border:1px solid #dce6e3;border-radius:12px;background:white}.market-filters .catalog-filter{margin:8px 0 20px}@media(min-width:761px){.market-filters summary{background:#f5f7f6}}.market-card{padding:16px;border-radius:18px}.market-card>small{color:#087b6b;font-weight:700}.market-card h2{margin-top:8px}.market-card p{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.market-card .catalog-meta{width:100%;font-size:13px;border-top:1px solid #dce6e3;padding-top:12px}.market-card .btn{width:100%}.catalog-filter{background:#fff;border:1px solid #dce6e3;padding:18px;border-radius:16px}.catalog-filter{display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin:26px 0}.catalog-filter label{display:grid;gap:4px;flex:1 1 160px}.catalog-filter input,.catalog-filter select{width:100%;padding:10px;border:1px solid #bdcbc5;border-radius:8px;background:white;color:#102a26}.catalog-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:20px}.catalog-grid .feature{display:flex;flex-direction:column;align-items:start}.catalog-grid h2{font-size:1.4rem}.catalog-grid .btn{margin-top:auto}.catalog-poster{width:100%;aspect-ratio:4/5;object-fit:contain;background:#e4e9e4;border-radius:8px;margin-bottom:14px}.catalog-detail{background:white;border:1px solid #dce6e3;border-radius:20px;padding:clamp(16px,3vw,32px);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:30px;margin-top:20px}.catalog-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin:16px 0}.catalog-detail.no-poster{grid-template-columns:1fr}.catalog-detail h1{line-height:1.35}.catalog-detail .catalog-meta{background:#f5f7f6;border-radius:12px;padding:16px}.catalog-actions{border-top:1px solid #dce6e3;padding-top:18px;display:flex;gap:10px;flex-wrap:wrap}.catalog-gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:15px}.catalog-gallery img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:10px}.catalog-meta small,.catalog-meta strong{display:block}.catalog-detail p{white-space:pre-wrap;overflow-wrap:anywhere}@media(max-width:650px){.catalog-detail{grid-template-columns:1fr}}';
 return new Response('<!doctype html><html lang="'+locale+'" dir="'+(i?'ltr':'rtl')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | Diba Media</title><style>'+publicCss+css+'</style></head><body>'+publicNav(locale,'catalog',other+(slug?encodeURIComponent(slug)+'/':''))+'<main class="section"><div class="wrap">'+body+'</div></main></body></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
}
