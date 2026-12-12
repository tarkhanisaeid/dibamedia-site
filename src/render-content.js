import { publishedContent } from './content.js';
const fields = {hero:{kicker:'.kicker',title:'h1',description:'.lede',note:'.fine'},problem:{title:'h2'},about:{title:'h2',description:'.sec-lede'},services:{title:'h2',description:'.sec-lede'},paths:{title:'h2',description:'.sec-lede'},how:{title:'h2',description:'.sec-lede'},markets:{title:'h2',description:'.sec-lede'},benefits:{title:'h2',description:'.sec-lede'},membership:{title:'h2',description:'.sec-lede'},faq:{title:'h2'},join:{title:'h2',description:'.lede'}};
export async function renderContent(response,db,locale){
 if (!db || response.status!==200 || !response.headers.get('content-type')?.includes('text/html')) return response;
 let rows;
 try {rows=await publishedContent(db,locale);} catch {return response;}
 if (!rows.length) return response;
 const rewriter=new HTMLRewriter();
 for(const {section,content} of rows){
  if (!Object.hasOwn(fields,section) || !content || typeof content!=='object') continue;
  const root=section==='hero'?'.hero':'#'+section;
  for(const [key,selector] of Object.entries(fields[section])){
   const value=content[key];
   if(typeof value==='string' && value.length<=10000)
    rewriter.on(root+' '+selector,{element(el){el.setInnerContent(value,{html:false});}});
  }
 }
 const result=rewriter.transform(response);
 const headers=new Headers(result.headers);
 headers.delete('etag');headers.delete('content-length');headers.delete('last-modified');
 headers.set('Cache-Control','no-store');
 return new Response(result.body,{status:result.status,headers});
}
