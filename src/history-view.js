import {sectionSchema,fieldLabels} from './content-schema.js';
import {listRevisions} from './revision-repository.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const actions={baseline:'وضعیت اولیه',save_draft:'ذخیره پیش‌نویس',publish:'انتشار',restore_draft:'بازگردانی به پیش‌نویس'};
export async function historyView(db,{locale,section,actor,before=Number.MAX_SAFE_INTEGER}){
 const schema=sectionSchema.find(s=>s.id===section);
 if(!schema||!['fa','en'].includes(locale)||!Number.isSafeInteger(before)||before<0)
   throw new TypeError('Invalid history query');
 const rows=await listRevisions(db,{locale,section,actor,before});
 const list=rows.map(row=>{
   const snapshot=row.snapshot??{};
   const details=(key,label)=>'<details><summary>'+label+'</summary>'+
     (snapshot[key]&&typeof snapshot[key]==='object'
       ? schema.keys.filter(k=>typeof snapshot[key][k]==='string').map(k=>'<p><b>'+esc(fieldLabels[k])+'</b><span dir="'+(locale==='fa'?'rtl':'ltr')+'" style="display:block;white-space:pre-wrap">'+esc(snapshot[key][k])+'</span></p>').join('')||'<p>بدون متن جایگزین</p>'
       : '<p>بدون محتوا</p>')+'</details>';
   return '<article><h2>نسخه '+esc(row.revision)+' — '+esc(actions[snapshot.action]??'نسخه ثبت‌شده')+'</h2><small>'+esc(row.created_at)+' | '+esc(row.actor)+'</small>'+details('draft','محتوای پیش‌نویس')+details('published','محتوای منتشرشده در این نسخه')+'</article>';
 }).join('');
 const more=rows.length===30?'<p><a href="/admin/history?lang='+locale+'&amp;section='+section+'&amp;before='+rows.at(-1).revision+'">نسخه‌های قدیمی‌تر</a></p>':'';
 return '<h1>تاریخچه '+esc(locale==='fa'?schema.fa:schema.en)+'</h1><p><a href="/admin/content?lang='+locale+'">بازگشت به محتوای سایت</a></p><p>بازگردانی نسخه در موتور محتوا پیاده‌سازی شده است؛ عملیات تغییر محتوا تا راه‌اندازی ورود مستقل غیرفعال است.</p>'+
   (list||'<p>هنوز نسخه‌ای ثبت نشده است.</p>')+more;
}
