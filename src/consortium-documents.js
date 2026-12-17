import {esc} from './media.js';
import {recordId} from './operations.js';
const categories={charter:'اساسنامه',membership:'آیین‌نامه عضویت',cooperation:'ضوابط همکاری',rights:'حقوق و تعهدات',forms:'فرم‌ها',other:'سایر'};
export async function saveDocument(db,d,a){
 if(a?.role!=='admin'||typeof a.email!=='string'||!Object.hasOwn(categories,d.category)||!['fa','en'].includes(d.locale))throw new TypeError('Invalid document');
 const title=(d.title||'').trim(),body=(d.body||'').trim();let url=(d.file_url||'').trim();
 if(!title||title.length>180||!body||body.length>40000||url.length>1000)throw new TypeError('Invalid content');
 if(url){const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)throw new TypeError('Invalid URL');url=u.href;}
 const r=await db.prepare("INSERT INTO consortium_documents(id,category,locale,title,body,file_url,version,actor) SELECT ?,?,?,?,?,?,COALESCE(MAX(version),0)+1,? FROM consortium_documents WHERE category=? AND locale=?").bind(crypto.randomUUID(),d.category,d.locale,title,body,url,a.email,d.category,d.locale).run();return {saved:r.meta.changes===1};
}
export async function publishDocument(db,d,a){
 if(a?.role!=='admin'||!(recordId(d.id)||['strategy-1405-v1-other','strategy-1405-v1-membership','strategy-1405-v1-cooperation','strategy-1405-v1-rights'].includes(d.id))||d.confirm!=='yes')throw new TypeError('Invalid approval');
 const r=await db.batch([
 db.prepare("UPDATE consortium_documents SET status='withdrawn' WHERE status='published' AND EXISTS(SELECT 1 FROM consortium_documents n WHERE n.id=? AND n.status='draft' AND n.category=consortium_documents.category AND n.locale=consortium_documents.locale AND n.version>consortium_documents.version)").bind(d.id),
 db.prepare("UPDATE consortium_documents SET status='published',published_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft' AND NOT EXISTS(SELECT 1 FROM consortium_documents n WHERE n.category=consortium_documents.category AND n.locale=consortium_documents.locale AND n.version>consortium_documents.version AND n.status IN ('published','withdrawn'))").bind(d.id)
 ]);return {saved:r[1].meta.changes===1};
}
export async function publicDocuments(db,locale){
 const rows=(await db.prepare("SELECT category,title,body,file_url,version,published_at FROM consortium_documents WHERE locale=? AND status='published' ORDER BY category").bind(locale).all()).results;
 return rows.map(r=>'<article class="feature document-card" data-category="'+esc(r.category)+'"><p class="document-category">'+esc(locale==='fa'?categories[r.category]:({charter:'Charter',membership:'Membership',cooperation:'Cooperation',rights:'Rights and obligations',forms:'Forms',other:'Other'})[r.category])+'</p><h2>'+esc(r.title)+'</h2><p>'+ (locale==='fa'?'نسخه ':'Version ')+r.version+' · '+esc(r.published_at)+'</p><details><summary>'+(locale==='fa'?'مطالعه سند':'Read document')+'</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(r.body)+'</p></details>'+(r.file_url?'<a href="'+esc(r.file_url)+'" rel="noopener noreferrer" target="_blank">'+(locale==='fa'?'فایل سند':'Document file')+'</a>':'')+'</article>').join('');
}
export async function documentAdmin(db,a){
 if(a?.role!=='admin')throw new TypeError('Invalid access');
 const rows=(await db.prepare("SELECT id,title,body,file_url,category,locale,version,status FROM consortium_documents ORDER BY created_at DESC LIMIT 200").all()).results;
 const csrf='<input type="hidden" name="csrf" value="'+esc(a.csrf)+'">';
 return '<h1>اسناد کنسرسیوم</h1><article><form method="post" action="/admin/documents/save">'+csrf+'<label>دسته<select name="category">'+Object.entries(categories).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>زبان<select name="locale"><option value="fa">فارسی</option><option value="en">English</option></select></label><label>عنوان<input name="title" maxlength="180" required></label><label>متن سند<textarea name="body" maxlength="40000" rows="12" required></textarea></label><label>نشانی HTTPS فایل<input name="file_url" type="url"></label><button>ثبت نسخه پیش‌نویس</button></form></article>'+rows.map(r=>'<article><h2>'+esc(r.title)+'</h2><p>'+esc(categories[r.category])+' · '+esc(r.locale)+' · '+r.version+' · '+esc(r.status)+'</p><details><summary>مطالعه متن و ایجاد نسخه اصلاح‌شده</summary><form method="post" action="/admin/documents/save">'+csrf+'<input type="hidden" name="category" value="'+esc(r.category)+'"><input type="hidden" name="locale" value="'+esc(r.locale)+'"><label>عنوان<input name="title" maxlength="180" required value="'+esc(r.title)+'"></label><label>متن سند<textarea name="body" maxlength="40000" rows="16" required>'+esc(r.body)+'</textarea></label><label>نشانی فایل<input name="file_url" type="url" value="'+esc(r.file_url)+'"></label><button>ذخیره به عنوان پیش‌نویس جدید</button></form></details>'+(r.status==='draft'?'<form method="post" action="/admin/documents/publish">'+csrf+'<input type="hidden" name="id" value="'+esc(r.id)+'"><label><input type="checkbox" name="confirm" value="yes" required> مصوب بودن و مجوز انتشار سند را تأیید می‌کنم</label><button>انتشار نسخه</button></form>':'')+'</article>').join('');
}
