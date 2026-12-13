import {imageSlots,isMediaId} from './media-slots.js';
import {sectionSchema,fieldLabels} from './content-schema.js';
import {listRevisions} from './revision-repository.js';
import {hidden,metadata} from './editor-view.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const actions={baseline:'وضعیت اولیه',save_draft:'ذخیره پیش‌نویس',publish:'انتشار',restore_draft:'بازگردانی به پیش‌نویس'};
export async function historyView(db,{locale,section,actor,before=Number.MAX_SAFE_INTEGER}){
 const schema=sectionSchema.find(s=>s.id===section);
 if(!schema||!['fa','en'].includes(locale)||!Number.isSafeInteger(before)||before<0)
   throw new TypeError('Invalid history query');
 const rows=await listRevisions(db,{locale,section,actor,before});
 const current=await db.prepare('SELECT revision FROM content WHERE locale=? AND section=?').bind(locale,section).first();
 const list=rows.map(row=>{
   const snapshot=row.snapshot??{};
   const details=(key,label)=>'<details><summary>'+label+'</summary>'+
     (snapshot[key]&&typeof snapshot[key]==='object'
       ? ([...schema.keys,...(schema.cardKeys||[])].filter(k=>typeof snapshot[key][k]==='string').map(k=>'<p><b>'+esc(fieldLabels[k]||((k.endsWith('_title')?'عنوان کارت ':'توضیح کارت ')+k.split('_')[1]))+'</b><span dir="'+(locale==='fa'?'rtl':'ltr')+'" style="display:block;white-space:pre-wrap">'+esc(snapshot[key][k])+'</span></p>').join('')+(imageSlots[section]||[]).filter(slot=>isMediaId(snapshot[key][slot.key])).map(slot=>'<p>'+esc(slot.label)+'<img src="/admin/media/file/'+snapshot[key][slot.key]+'" alt="" style="display:block;max-width:180px;border-radius:8px"></p>').join(''))||'<p>بدون محتوای جایگزین</p>'
       : '<p>بدون محتوا</p>')+'</details>';
   const restore=actor.role==='admin'&&current&&row.revision<current.revision&&snapshot.draft&&actor.csrf?
     '<form action="/admin/restore" method="post">'+metadata(locale,section,current.revision,actor)+hidden('targetRevision',row.revision)+'<button class="secondary">بازگرداندن این نسخه به پیش‌نویس</button></form>':'';
   return '<article><h2>نسخه '+esc(row.revision)+' — '+esc(Object.hasOwn(actions,snapshot.action)?actions[snapshot.action]:'نسخه ثبت‌شده')+'</h2><small>'+esc(row.created_at)+' | '+esc(row.actor)+'</small>'+details('draft','محتوای پیش‌نویس')+details('published','محتوای منتشرشده در این نسخه')+restore+'</article>';
 }).join('');
 const more=rows.length===30?'<p><a href="/admin/history?lang='+locale+'&amp;section='+section+'&amp;before='+rows.at(-1).revision+'">نسخه‌های قدیمی‌تر</a></p>':'';
 return '<h1>تاریخچه '+esc(locale==='fa'?schema.fa:schema.en)+'</h1><p><a href="/admin/content?lang='+locale+'&amp;section='+section+'">بازگشت به محتوای سایت</a></p><p>بازیابی یک پیش‌نویس جدید می‌سازد؛ نسخه عمومی تا انتشار بعدی تغییر نمی‌کند.</p>'+(list||'<p>هنوز نسخه‌ای ثبت نشده است.</p>')+more;
}
