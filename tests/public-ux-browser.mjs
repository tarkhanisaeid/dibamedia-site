import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('preview-screenshots',{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 for(const width of [1920,1440,390]){
 const page=await browser.newPage({viewport:{width,height:900}});
 for(const root of ['/','/en/']){
 for(const section of ['','catalog/','members/','documents/','opportunities/','membership/','about/','services/','activity/']){
 const path=root+section,response=await page.goto('http://127.0.0.1:8787'+path);
 assert.equal(response.status(),200,path);
 await page.locator('main').waitFor();
 if(section===''&&width>=1051){const b=await page.locator('.hub-hero').boundingBox();assert.ok(b.x<=2&&b.width>=width-20,'Hero must be full bleed '+width);}
 if(section===''){const canvas=page.locator('.living-silk');await canvas.waitFor();await page.waitForFunction(()=>{const c=document.querySelector('.living-silk');return c.width>300&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v!==0);});const before=await canvas.evaluate(c=>c.toDataURL());await page.mouse.move(width*.7,220);await page.waitForTimeout(300);assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),before,'Silk should animate');}

 if(section===''){const carousel=page.locator('.showcase');assert.ok(await carousel.locator('.hub-card').count()>=4);await carousel.locator('[data-pause]').click();assert.equal(await carousel.locator('[data-pause]').getAttribute('aria-pressed'),'true');const before=await carousel.locator('.showcase-active').getAttribute('href');await carousel.locator('[data-step="1"]').click();assert.notEqual(await carousel.locator('.showcase-active').getAttribute('href'),before);await carousel.locator('[data-step="-1"]').click();assert.equal(await carousel.locator('.showcase-active').getAttribute('href'),before);}
 if(section==='catalog/'){const filter=page.locator('.market-filters summary');await filter.click();assert.ok(await page.locator('.catalog-filter input[name=q]').isVisible(),'Filter input must be visible after opening');await filter.click();assert.ok(!(await page.locator('.catalog-filter input[name=q]').isVisible()),'Filter input must hide after closing');}
 assert.ok(await page.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth+2),'Overflow '+path+' '+width);
 if(width===390){const menu=page.locator('.mobile-nav summary');await menu.click();assert.ok(await page.locator('.mobile-nav nav a').first().isVisible());await menu.click();}
 await page.screenshot({path:'preview-screenshots/'+(root==='/en/'?'en':'fa')+'-'+(section.replace('/','')||'home')+'-'+width+'.png',fullPage:true});
 }
 }
 await page.close();
 }
}finally{await browser.close();}
