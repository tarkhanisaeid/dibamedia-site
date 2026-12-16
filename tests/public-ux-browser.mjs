import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('preview-screenshots',{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 for(const width of [1440,390]){
 const page=await browser.newPage({viewport:{width,height:900}});
 for(const root of ['/','/en/']){
 for(const section of ['','catalog/','members/','documents/','opportunities/','membership/','about/','services/','activity/']){
 const path=root+section,response=await page.goto('http://127.0.0.1:8787'+path);
 assert.equal(response.status(),200,path);
 await page.locator('main').waitFor();
 if(section==='catalog/'){const filter=page.locator('.market-filters summary');await filter.click();assert.ok(await page.locator('.catalog-filter input[name=q]').isVisible(),'Filter input must be visible after opening');await filter.click();assert.ok(!(await page.locator('.catalog-filter input[name=q]').isVisible()),'Filter input must hide after closing');}
 assert.ok(await page.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth+2),'Overflow '+path+' '+width);
 if(width===390){const menu=page.locator('.mobile-nav summary');await menu.click();assert.ok(await page.locator('.mobile-nav nav a').first().isVisible());await menu.click();}
 await page.screenshot({path:'preview-screenshots/'+(root==='/en/'?'en':'fa')+'-'+(section.replace('/','')||'home')+'-'+width+'.png',fullPage:true});
 }
 }
 await page.close();
 }
}finally{await browser.close();}
