import {esc,checkMedia,listMedia} from './media.js';
function admin(a){if(a?.role!=='admin'||!a.email)throw new TypeError('Forbidden');}
export async function saveShowcase(db,d,a){
 admin(a);
 const title=String(d.title||'').trim(),destination=String(d.destination||''),position=Number(d.position);
 if(!['fa','en'].includes(d.locale)||!title||title.length>180||!/^\/(?:en\/)?(?:catalog|members|activity|opportunities|documents|membership|services|about|markets)(?:\/[a-zA-Z0-9_-]+)?\/$/.test(destination)||!Number.isInteger(position)||position<0||position>999||!d.media_id)throw new TypeError('Invalid slide');
 await checkMedia(db,[d.media_id]);
 await db.prepare("INSERT INTO home_showcase(id,locale,title,media_id,destination,position,actor) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),d.locale,title,d.media_id,destination,position,a.email).run();
}
export async function setShowcaseStatus(db,d,a){
 admin(a);if(d.confirm!=='yes'||!['published','withdrawn'].includes(d.status))throw new TypeError('Invalid publication');
 const r=await db.prepare("UPDATE home_showcase SET status=? WHERE id=? AND status<>?").bind(d.status,d.id,d.status).run();return r.meta.changes===1;
}
export async function showcaseAdmin(db,a){
 admin(a);const media=await listMedia(db),rows=(await db.prepare("SELECT * FROM home_showcase ORDER BY locale,position,id LIMIT 200").all()).results;
 const csrf='<input type="hidden" name="csrf" value="'+esc(a.csrf)+'">';
 return '<h1>ویترین صفحه اول</h1><article><form method="post" action="/admin/showcase/save">'+csrf+'<label>زبان<select name="locale"><option value="fa">فارسی</option><option value="en">English</option></select></label><label>عنوان<input name="title" maxlength="180" required></label><label>تصویر<select name="media_id" required><option value="">انتخاب تصویر</option>'+media.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.filename)+'</option>').join('')+'</select></label><label>مسیر داخلی مقصد<input name="destination" placeholder="/catalog/" required></label><label>ترتیب (۰ تا ۸۹۹ ویترین؛ ۹۰۰ تا ۹۹۹ فقط حامی نهادی دارای مجوز انتشار)<input type="number" name="position" min="0" max="999" value="0" required></label><button>ثبت پیش‌نویس</button></form></article>'+rows.map(r=>'<article><h2>'+esc(r.title)+'</h2><p>'+esc(r.locale)+' · '+r.position+' · '+esc(r.status)+'</p><img src="/admin/media/file/'+esc(r.media_id)+'" alt="" width="160"><form method="post" action="/admin/showcase/status">'+csrf+'<input type="hidden" name="id" value="'+esc(r.id)+'"><input type="hidden" name="status" value="'+(r.status==='published'?'withdrawn':'published')+'"><label><input type="checkbox" name="confirm" value="yes" required> تأیید تغییر وضعیت عمومی</label><button>'+(r.status==='published'?'خروج از ویترین':'انتشار')+'</button></form></article>').join('');
}
export async function publicInstitutionalSupport(db,locale){
 if(!db)return '';const rows=(await db.prepare("SELECT title,media_id,destination FROM home_showcase WHERE locale=? AND status='published' AND position>=900 ORDER BY position,id LIMIT 12").bind(locale).all()).results;
 return rows.map(r=>'<a href="'+esc(r.destination)+'"><img src="/media/'+esc(r.media_id)+'" alt="" loading="lazy"><span>'+esc(r.title)+'</span></a>').join('');
}
export async function publicShowcase(db,locale){
 if(!db)return '';const rows=(await db.prepare("SELECT title,media_id,destination FROM home_showcase WHERE locale=? AND status='published' AND position<900 ORDER BY position,id LIMIT 12").bind(locale).all()).results;
 return rows.map(r=>'<a class="hub-card showcase-work" href="'+esc(r.destination)+'"><img src="/media/'+esc(r.media_id)+'" alt="" loading="lazy"><h2>'+esc(r.title)+'</h2><span aria-hidden="true">'+(locale==='fa'?'←':'→')+'</span></a>').join('');
}
