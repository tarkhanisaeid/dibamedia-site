import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base='https://dibamedia-site.tarkhani-saeid.workers.dev';
await mkdir('production-audit',{recursive:true});
const browser=await chromium.launch({headless:true});
const report=[];
try{
 for(const width of [1440,768,390]){
 const page=await browser.newPage({viewport:{width,height:900}});
 await page.route('**/*',route=>['GET','HEAD'].includes(route.request().method())?route.continue():route.abort());
 for(const root of ['/','/en/'])for(const section of ['','catalog/','members/','documents/','opportunities/','membership/','about/','services/','activity/']){
 const path=root+section,errors=[];
 const failed=r=>errors.push({url:r.url(),error:r.failure()?.errorText});
 const response=r=>{if(r.status()>=400)errors.push({url:r.url(),status:r.status()});};
 page.on('requestfailed',failed);page.on('response',response);
 const row={path,width,errors};
 try{
 const res=await page.goto(base+path,{waitUntil:'load',timeout:30000});
 await page.locator('img').evaluateAll(async imgs=>{for(const i of imgs)i.loading='eager';await Promise.race([Promise.allSettled(imgs.map(i=>i.decode())),new Promise(resolve=>setTimeout(resolve,8000))]);});
 row.status=res?.status();row.title=await page.title();
 row.main=await page.locator('main').count();
 row.overflow=await page.evaluate(()=>document.body.scrollWidth>innerWidth+2);
 row.brokenImages=await page.locator('img').evaluateAll(imgs=>imgs.filter(i=>!i.complete||!i.naturalWidth).map(i=>i.getAttribute('src')));
 await page.screenshot({path:'production-audit/'+(root==='/en/'?'en':'fa')+'-'+(section.replace('/','')||'home')+'-'+width+'.png',fullPage:true,timeout:15000});
 }catch(e){row.error=String(e);}
 finally{page.off('requestfailed',failed);page.off('response',response);report.push(row);}
 }
 await page.close();
 }
}finally{await browser.close();await writeFile('production-audit/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));}
if(report.some(r=>r.error||r.status!==200||!r.main||r.overflow||r.brokenImages?.length||r.errors.length))process.exitCode=1;
