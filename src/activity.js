import {esc} from './media.js';
import {publicCss} from './public-style.js';
export const kinds={news:['خبر','News'],event:['رویداد','Event'],opportunity:['فرصت تجاری','Business opportunity'],report:['گزارش فعالیت','Activity report']};
export const activityPath=locale=>(locale==='en'?'/en/':'/')+'activity/';
export const eligibleSQL="published IS NOT NULL AND (COALESCE(json_extract(published,'$.visible_from'),'')='' OR datetime(json_extract(published,'$.visible_from'))<=CURRENT_TIMESTAMP)";
function localeSQL(locale){if(!['fa','en'].includes(locale))throw new TypeError('Invalid locale');return " AND COALESCE(json_extract(published,'$.audience'),'both') IN ('both','"+locale+"')";}
const unpack=r=>({id:r.id,date:r.published_at,content:JSON.parse(r.published)});
export async function readActivities(db,locale,{kind='',q='',page=1,id='',limit=12}={}){
 if(kind&&!Object.hasOwn(kinds,kind)||q.length>120||!Number.isInteger(page)||page<1||page>10000)throw new TypeError('Invalid filters');
 const args=[],conds=[eligibleSQL+localeSQL(locale)];
 if(kind){conds.push("COALESCE(json_extract(published,'$.kind'),'news')=?");args.push(kind);}
 if(q){conds.push("(instr(lower(json_extract(published,'$."+locale+".title')),lower(?))>0 OR instr(lower(json_extract(published,'$."+locale+".body')),lower(?))>0)");args.push(q,q);}
 if(id){conds.push('id=?');args.push(id);}
 const {results}=await db.prepare('SELECT id,published,published_at FROM site_updates WHERE '+conds.join(' AND ')+" ORDER BY COALESCE(NULLIF(json_extract(published,'$.visible_from'),''),published_at) DESC,id DESC LIMIT ? OFFSET ?").bind(...args,limit+1,(page-1)*limit).all();
 return {items:results.slice(0,limit).map(unpack),more:results.length>limit};
}
const kindLabel=(k,locale)=>kinds[k]?.[locale==='en'?1:0]||kinds.news[locale==='en'?1:0];
const photo=(u,x)=>u.content.image?'<img class="activity-image" loading="lazy" src="/media/'+esc(u.content.image)+'" alt="'+esc(x.title)+'">':'';
export function activityCard(u,locale,{full=false,home=false}={}){
 const c=u.content,x=c[locale];if(!x)return '';
 const en=locale==='en',date=c.visible_from||u.date,link=activityPath(locale)+u.id+'/';
 const short=home?x.body:x.body.slice(0,230)+(x.body.length>230?'…':'');
 return '<article class="update activity-card">'+photo(u,x)+'<div class="activity-copy"><small class="activity-kind">'+esc(kindLabel(c.kind,locale))+'</small> <time datetime="'+esc(date)+'">'+esc(date?.slice(0,10))+'</time><h'+(full?'1':'3')+'>'+(full?esc(x.title):'<a href="'+link+'">'+esc(x.title)+'</a>')+'</h'+(full?'1':'3')+'>'+(c.event_date?'<p><b>'+(en?'Date / deadline: ':'تاریخ / مهلت: ')+'</b><time>'+esc(c.event_date)+'</time></p>':'')+(x.location?'<p><b>'+(en?'Location: ':'مکان: ')+'</b>'+esc(x.location)+'</p>':'')+'<p class="activity-body">'+esc(full?x.body:short)+'</p>'+(full?(c.link?'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+esc(c.link)+'">'+(en?'Official link':'پیوند رسمی')+'</a>':''):(home?'':'<a class="btn secondary" href="'+link+'">'+(en?'Read more':'ادامه مطلب')+'</a>'))+'</div></article>';
}
export const activityCss='.activity-card{overflow:hidden}.activity-image{width:100%;max-height:420px;aspect-ratio:16/9;object-fit:cover;border-radius:10px}.activity-copy{min-width:0}.activity-kind{font-weight:700;color:#298979}.activity-body{white-space:pre-wrap;overflow-wrap:anywhere}.activity-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:20px}.activity-grid .activity-card{display:flex;flex-direction:column}.activity-filter{display:flex;align-items:end;gap:12px;flex-wrap:wrap;margin:24px 0}.activity-filter label{display:grid;flex:1 1 180px;gap:4px}.activity-filter input,.activity-filter select{padding:12px;border:1px solid #bdcbc5;border-radius:8px;background:white;color:#102a26;width:100%}.activity-detail{max-width:850px;margin:24px auto}.activity-detail .activity-image{max-height:480px}.activity-card h3{margin:10px 0}.activity-card a{overflow-wrap:anywhere}';
export async function activityPage(db,locale,url,id){
 const en=locale==='en',root=en?'/en/':'/',path=activityPath(locale),other=activityPath(en?'fa':'en'),title=en?'News, events & opportunities':'اخبار، رویدادها و فرصت‌های تجاری';
 let body,status=200,pageTitle=title;
 if(id){
  const {items}=await readActivities(db,locale,{id,limit:1});
  if(items.length){pageTitle=items[0].content[locale].title;body='<a href="'+path+'">'+(en?'All activities':'همه فعالیت‌ها')+'</a><div class="activity-detail">'+activityCard(items[0],locale,{full:true})+'</div>';}
  else{status=404;body='<h1>'+(en?'Activity not available':'این فعالیت در دسترس نیست')+'</h1><a href="'+path+'">'+title+'</a>';}
 }else{
  const kind=url.searchParams.get('kind')||'',q=(url.searchParams.get('q')||'').trim(),page=Number(url.searchParams.get('page')||1),{items,more}=await readActivities(db,locale,{kind,q,page});
  const pageLink=p=>path+'?'+esc(new URLSearchParams({kind,q,page:String(p)}).toString());
  body='<h1>'+title+'</h1><form class="activity-filter" method="get" action="'+path+'"><label>'+(en?'Search':'جست‌وجو')+'<input name="q" maxlength="120" value="'+esc(q)+'"></label><label>'+(en?'Category':'دسته‌بندی')+'<select name="kind"><option value="">'+(en?'All':'همه')+'</option>'+Object.entries(kinds).map(([k,v])=>'<option value="'+k+'"'+(kind===k?' selected':'')+'>'+esc(v[en?1:0])+'</option>').join('')+'</select></label><button class="btn">'+(en?'Filter':'فیلتر')+'</button><a href="'+path+'">'+(en?'Clear':'پاک کردن')+'</a></form>'+(items.length?'<div class="activity-grid">'+items.map(u=>activityCard(u,locale)).join('')+'</div>':'<p>'+(en?'No published activities match these filters.':'هنوز فعالیت منتشرشده‌ای مطابق این شرایط وجود ندارد.')+'</p>')+'<div class="actions" style="margin-top:20px">'+(page>1?'<a class="btn" href="'+pageLink(page-1)+'">'+(en?'Previous':'قبلی')+'</a> ':'')+(more?'<a class="btn" href="'+pageLink(page+1)+'">'+(en?'Next':'بعدی')+'</a>':'')+'</div>';
 }
 return new Response('<!doctype html><html lang="'+locale+'" dir="'+(en?'ltr':'rtl')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(pageTitle)+' | Diba Media</title><style>'+publicCss+activityCss+'</style></head><body><header class="top"><div class="wrap navrow"><a class="brand" href="'+root+'#top"><img src="/assets/img/mark.png" alt="">'+(en?'Diba Media':'دیبامدیا')+'</a><div class="nav-actions"><a href="'+root+'">'+(en?'Home':'خانه')+'</a><a class="lang" href="'+other+(id?id+'/':'')+'">'+(en?'فارسی':'EN')+'</a></div></div></header><main class="section"><div class="wrap">'+body+'</div></main></body></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
}
