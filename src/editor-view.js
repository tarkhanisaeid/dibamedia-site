import {sectionSchema,fieldLabels} from './content-schema.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const hidden=(name,value)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
export const metadata=(locale,section,revision,actor)=>hidden('csrf',actor.csrf)+hidden('locale',locale)+hidden('section',section)+hidden('revision',revision);
export async function editorView(db,locale,actor){
 if(!['fa','en'].includes(locale)) throw new TypeError('Invalid locale');
 const {results}=await db.prepare('SELECT section,draft,published,revision FROM content WHERE locale=?').bind(locale).all();
 const rows=new Map(results.map(r=>[r.section,r]));
 return '<h1>ویرایشگر محتوا — '+(locale==='fa'?'فارسی':'English')+'</h1><p>فیلد خالی یعنی متن ثابت اصلی سایت. ابتدا پیش‌نویس را ذخیره کنید؛ سپس انتشار را بزنید. تغییر ذخیره‌نشده منتشر نمی‌شود.</p>'+sectionSchema.map(s=>{
   const row=rows.get(s.id);
   const draft=row?JSON.parse(row.draft):{};
   const revision=row?.revision??0;
   const fields=metadata(locale,s.id,revision,actor);
   const isPublished=row?.published!==null&&row?.published!==undefined;
   const pending=!!row&&(!isPublished||row.published!==row.draft);
   return '<article id="'+s.id+'"><h2>'+esc(locale==='fa'?s.fa:s.en)+'</h2><small>نسخه '+revision+' | '+(pending?'پیش‌نویس آماده انتشار':isPublished?'منتشرشده':'متن اصلی سایت')+'</small><p><a href="/admin/history?lang='+locale+'&amp;section='+s.id+'">تاریخچه نسخه‌ها</a></p><form action="/admin/save" method="post">'+fields+s.keys.map(k=>'<p><label>'+esc(fieldLabels[k])+'<textarea name="'+k+'" maxlength="10000" dir="'+(locale==='fa'?'rtl':'ltr')+'" rows="3" placeholder="'+(locale==='fa'?'متن اصلی سایت':'Original site copy')+'">'+esc(draft[k])+'</textarea></label></p>').join('')+'<button>ذخیره پیش‌نویس</button></form><form action="/admin/publish" method="post">'+fields+'<button class="secondary" '+(pending?'':'disabled')+'>انتشار آخرین پیش‌نویس ذخیره‌شده</button></form></article>';
 }).join('');
}
