import {publishedContent} from './content.js';
import {sectionSchema} from './content-schema.js';
import {imageSlots,isMediaId} from './media-slots.js';
import {imageMetadata,esc} from './media.js';
const fields={hero:{kicker:'.kicker',title:'h1',description:'.lede',note:'.fine'},problem:{title:'h2'},about:{title:'h2',description:'.sec-lede'},services:{title:'h2',description:'.sec-lede'},paths:{title:'h2',description:'.sec-lede'},how:{title:'h2',description:'.sec-lede'},markets:{title:'h2',description:'.sec-lede'},benefits:{title:'h2',description:'.sec-lede'},membership:{title:'h2',description:'.sec-lede'},faq:{title:'h2'},join:{title:'h2',description:'.lede'}};
export async function renderContent(response,db,locale,options={}){
 if(!db||response.status!==200||!response.headers.get('content-type')?.includes('text/html'))return response;
 let rows,images;
 try{rows=options.rows??await publishedContent(db,locale);images=await imageMetadata(db,rows.flatMap(({section,content})=>(imageSlots[section]||[]).map(s=>content?.[s.key]).filter(isMediaId)));}catch{return response;}
 if(!rows.length&&!options.preview)return response;
 const rewriter=new HTMLRewriter();
 if(options.preview){
  rewriter.on('head',{element(el){el.prepend('<base href="'+(locale==='fa'?'/':'/en/')+'">',{html:true});}});
  rewriter.on('body',{element(el){el.prepend('<div style="padding:12px;text-align:center;background:#c9962a;color:#141917;font-weight:700;position:relative;z-index:1000">پیش‌نمایش خصوصی پیش‌نویس — هنوز منتشر نشده است</div>',{html:true});}});
 }
 for(const {section,content} of rows){
  if(!Object.hasOwn(fields,section)||!content||typeof content!=='object')continue;
  const root=section==='hero'?'.hero':'#'+section;
  for(const [key,selector] of Object.entries(fields[section])){
   const value=content[key];
   if(typeof value==='string'&&value.length<=10000)rewriter.on(root+' '+selector,{element(el){el.setInnerContent(value,{html:false});}});
  }
  const schema=sectionSchema.find(s=>s.id===section);
  for(const key of schema?.cardKeys||[]){
   const value=content[key];
   if(typeof value==='string'&&value.length<=10000)rewriter.on(root+' [data-field="'+key+'"]',{element(el){el.setInnerContent(value,{html:false});}});
  }
  for(const slot of imageSlots[section]||[]){
   const id=content[slot.key],image=images.get(id);
   if(!image)continue;
   const html='<figure class="cms-image" style="margin:0 0 24px;position:relative;overflow:hidden;border-radius:8px;aspect-ratio:'+slot.ratio+'"><img src="'+(options.preview?'/admin/media/file/':'/media/')+id+'" alt="'+esc(image['alt_'+locale])+'" loading="'+(section==='hero'?'eager':'lazy')+'" decoding="async" style="height:100%;width:100%;display:block;object-fit:cover">'+(image.object_key?.startsWith('generated/')?'<figcaption style="position:absolute;bottom:9px;inset-inline-end:9px;background:#102a26db;color:white;font-size:11px;padding:3px 8px;border-radius:5px">'+(locale==='fa'?'تصویر مفهومی':'Concept illustration')+'</figcaption>':'')+'</figure>';
   let index=0;
   rewriter.on(slot.selector,{element(el){if(slot.index===undefined||index++===slot.index)el[slot.position](html,{html:true});}});
  }
 }
 const result=rewriter.transform(response),headers=new Headers(result.headers);
 headers.delete('etag');headers.delete('content-length');headers.delete('last-modified');headers.set('Cache-Control','no-store');if(options.preview)headers.set('X-Robots-Tag','noindex, nofollow');
 return new Response(result.body,{status:result.status,headers});
}
