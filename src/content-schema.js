import {visitorRoutes,visitorSectionId} from './visitor-copy.js';
import {cardLabels} from './site-copy.js';
import {imageSlots,isMediaId} from './media-slots.js';
const sections = [
 ['hero','بنر اصلی','Hero',['kicker','title','description','note']],
 ['problem','ضرورت شکل‌گیری','Problem',['title']],
 ['about','معرفی دیبامدیا','About',['title','description']],
 ['services','خدمات','Services',['title','description']],
 ['paths','مسیرهای عرضه','Commercial pathways',['title','description']],
 ['how','مسیر اثر تا قرارداد','Process',['title','description']],
 ['markets','بازار داخلی و بین‌المللی','Markets',['title','description']],
 ['benefits','مزایای عضویت','Benefits',['title','description']],
 ['membership','شروع همکاری','Collaboration',['title','description']],
 ['faq','پرسش‌های متداول','FAQ',['title']],
 ['join','ثبت درخواست همکاری','Application',['title','description']],
 ...visitorRoutes.map(r=>[visitorSectionId(r[0]),'مخاطبان | '+r[1],r[2],['title','kicker','description','note']])
];
export const sectionSchema = Object.freeze(sections.map(([id,fa,en,keys])=>Object.freeze({id,fa,en,keys:Object.freeze(keys),cardKeys:Object.freeze((cardLabels.fa[id]||[]).flatMap((_,i)=>['card_'+(i+1)+'_title','card_'+(i+1)+'_body']))})));
export const fieldLabels = Object.freeze({kicker:'عنوان کوتاه',title:'تیتر',description:'توضیحات',note:'یادداشت'});
export function validateContent(section,value){
 const schema=sectionSchema.find(s=>s.id===section);
 if(!schema || !value || typeof value!=='object' || Array.isArray(value)) throw new TypeError('Invalid content');
 const entries=Object.entries(value);
 for(const [key,text] of entries){
  if(imageSlots[section]?.some(slot=>slot.key===key)){if(!isMediaId(text))throw new TypeError('Invalid image');}
  else if(!schema.keys.includes(key)&&!schema.cardKeys.includes(key)||typeof text!=='string'||text.length>10000) throw new TypeError('Invalid field');
 }
 return Object.fromEntries(entries);
}
