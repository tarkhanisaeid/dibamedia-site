import {sectionSchema,fieldLabels} from './content-schema.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function editorView(db,locale){
 if(!['fa','en'].includes(locale)) return '<h1>زبان نامعتبر</h1>';
 const {results}=await db.prepare('SELECT section,draft,published,revision FROM content WHERE locale=?').bind(locale).all();
 const rows=new Map(results.map(r=>[r.section,r]));
 return '<h1>ویرایشگر محتوا</h1><p><a href="/admin">داشبورد</a> | <a href="/admin/content?lang=fa">فارسی</a> | <a href="/admin/content?lang=en">English</a></p><p>پیش‌نمایش فرم‌ها؛ ذخیره هنوز فعال نیست. فیلد خالی یعنی مقدار اصلی سایت.</p>'+sectionSchema.map(s=>{
 const row=rows.get(s.id);const draft=row?JSON.parse(row.draft):{};
 return '<article><h2>'+esc(locale==='fa'?s.fa:s.en)+'</h2><small>نسخه '+esc(row?.revision??0)+' | '+(row?.published?'منتشرشده':'بدون انتشار CMS')+'</small><p><a href="/admin/history?lang='+locale+'&amp;section='+s.id+'">تاریخچه نسخه‌ها</a></p>'+s.keys.map(k=>'<p><label>'+esc(fieldLabels[k])+'<textarea disabled dir="'+(locale==='fa'?'rtl':'ltr')+'" rows="3" style="display:block;width:100%;box-sizing:border-box;margin-top:8px;background:#141b18;color:#eee;border:1px solid #53615b;padding:10px">'+esc(draft[k])+'</textarea></label></p>').join('')+'</article>';
 }).join('');
}
