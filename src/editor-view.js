import {sectionSchema,fieldLabels} from './content-schema.js';
import {imageSlots} from './media-slots.js';
import {listMedia,esc} from './media.js';
import {siteCopy,cardLabels} from './site-copy.js';
import {statusPill} from './admin-ui.js';
export const hidden=(name,value)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
export const metadata=(locale,section,revision,actor)=>hidden('csrf',actor.csrf)+hidden('locale',locale)+hidden('section',section)+hidden('revision',revision);
export async function editorView(db,locale,actor,selected='hero'){
 if(!['fa','en'].includes(locale))throw new TypeError('Invalid locale');
 const schema=sectionSchema.find(s=>s.id===selected);if(!schema)throw new TypeError('Invalid section');
 const {results}=await db.prepare('SELECT section,draft,published,revision FROM content WHERE locale=?').bind(locale).all();
 const rows=new Map(results.map(r=>[r.section,r])),library=await listMedia(db),row=rows.get(schema.id),draft=row?JSON.parse(row.draft):{},revision=row?.revision??0;
 const fields=metadata(locale,schema.id,revision,actor),pending=!!row&&row.draft!==row.published;
 const url='/admin/content?lang='+locale+'&amp;section=',returnUrl='/admin/media?lang='+locale+'&amp;section='+schema.id+'#upload';
 const slots=imageSlots[schema.id]||[];
 const thumb=(slot,i)=>{
  const current=library.find(m=>m.id===draft[slot.key]),label=slot.index===undefined?slot.label:(cardLabels.fa[schema.id]?.[slot.index]||slot.label);
  return '<div class="slot"><div class="thumb"><span>بدون تصویر</span><img '+(current?'src="/admin/media/file/'+current.id+'"':'hidden')+' alt="" loading="lazy"></div><label for="slot-'+i+'">'+esc(label)+'</label><select id="slot-'+i+'" name="'+slot.key+'" data-image-select><option value="">بدون تصویر</option>'+library.map(m=>'<option value="'+m.id+'" '+(m.id===draft[slot.key]?'selected':'')+'>'+esc(m['alt_'+locale]||m.filename)+'</option>').join('')+'</select></div>';
 };
 const textFields=schema.keys.map(k=>'<div class="field"><label for="field-'+k+'">'+esc(fieldLabels[k])+' <button type="button" class="tiny" data-original="field-'+k+'">قرار دادن متن اصلی</button></label><textarea id="field-'+k+'" name="'+k+'" maxlength="10000" dir="'+(locale==='fa'?'rtl':'ltr')+'" rows="'+(k==='title'?2:4)+'" placeholder="'+esc(siteCopy[locale]?.[schema.id]?.[k]||'متن اصلی سایت')+'">'+esc(draft[k])+'</textarea></div>').join('');
 const navigation='<aside class="panel section-list"><h2>بخش‌های صفحه</h2>'+sectionSchema.map(s=>'<a '+(s.id===selected?'class="active" aria-current="page"':'')+' href="'+url+s.id+'"><span>'+esc(s.fa)+'</span>'+statusPill(rows.get(s.id))+'</a>').join('')+'</aside>';
 return '<div class="titlebar"><div><h1>ویرایش صفحه '+(locale==='fa'?'فارسی':'انگلیسی')+'</h1><p>انتخاب بخش، تنظیم متن و جایگاه تصاویر</p></div><div class="actions"><a class="btn secondary" href="/admin/preview?lang='+locale+'" target="_blank" rel="noopener">پیش‌نمایش پیش‌نویس ↗</a><a class="btn secondary" href="'+(locale==='fa'?'/':'/en/')+'" target="_blank" rel="noopener">نسخه عمومی ↗</a></div></div><div class="split"><div><article id="'+schema.id+'"><div class="panel-head"><div><h2>'+esc(schema.fa)+'</h2><small>نسخه '+revision+'</small></div>'+statusPill(row)+'</div><form action="/admin/save" method="post">'+fields+'<h3>متن بخش</h3><p class="hint">متن خاکستری، متن اصلی سایت است. فیلد خالی آن را حفظ می‌کند.</p><div style="height:12px"></div>'+textFields+'<div class="panel-head"><div><h2>جایگاه تصاویر</h2><small>'+slots.length+' جایگاه اختیاری در این بخش</small></div><a class="btn secondary" href="'+returnUrl+'">+ بارگذاری تصویر</a></div>'+(!library.length?'<p class="notice warning">کتابخانه خالی است. ابتدا تصویر بارگذاری کنید و سپس در اینجا انتخاب کنید.</p>':'')+'<div class="slot-grid">'+slots.map(thumb).join('')+'</div><p class="hint">تصاویر تا زمان انتشار روی سایت عمومی ظاهر نمی‌شوند. برای رفتن به کتابخانه، ابتدا تغییرات را ذخیره کنید.</p><div style="height:20px"></div><button>ذخیره پیش‌نویس</button></form></article><article><div class="panel-head"><div><h2>انتشار</h2><small>فقط آخرین پیش‌نویس ذخیره‌شده منتشر می‌شود.</small></div></div><div class="actions"><form action="/admin/publish" method="post">'+fields+'<button '+(pending?'':'disabled')+'>انتشار آخرین پیش‌نویس ذخیره‌شده</button></form><a class="btn secondary" href="/admin/history?lang='+locale+'&amp;section='+schema.id+'">تاریخچه نسخه‌ها</a></div></article></div>'+navigation+'</div>';
}
