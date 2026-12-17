import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('preview-screenshots',{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 for(const width of [1920,1440,768,390]){
 const page=await browser.newPage({viewport:{width,height:900}});
 for(const root of ['/','/en/']){
 for(const section of ['','catalog/','members/','documents/','opportunities/','membership/','about/','services/','activity/']){
 const path=root+section,response=await page.goto('http://127.0.0.1:8787'+path);
 assert.equal(response.status(),200,path);
 await page.locator('main').waitFor();
 if(section===''){const hero=page.locator('.editorial-hero'),mosaic=page.locator('.editorial-mosaic'),columns=page.locator('.editorial-column');assert.ok(await hero.isVisible());assert.ok(await mosaic.isVisible());assert.equal(await columns.count(),5);const b=await hero.boundingBox();assert.ok(b.width>=width*.90,'Editorial hero width '+width);if(width>=481){const copy=await page.locator('.editorial-copy').boundingBox();assert.ok(Math.abs(copy.width/b.width-.42)<.03,'Hero split');}if(width<=1050){const first=columns.first();await first.locator('summary').click();assert.equal(await first.getAttribute('open'),null);await first.locator('summary').click();assert.notEqual(await first.getAttribute('open'),null);}}
 if(section==='documents/'){
 const cards=page.locator('.document-card'),search=page.locator('#document-search'),category=page.locator('#document-category');
 assert.equal(await cards.count(),2);
 await category.locator('option[value=rights]').waitFor({state:'attached'});
 assert.ok(!(await page.locator('main').textContent()).includes('PrivateDraftToken'));
 await search.fill('UniqueRightsToken');assert.equal(await page.locator('.document-card:visible').count(),1);
 await search.fill('');await category.selectOption('membership');assert.equal(await page.locator('.document-card:visible').count(),1);
 await category.selectOption('');assert.equal(await page.locator('.document-card:visible').count(),2);
 if(root==='/'){await search.fill('همكاري');assert.equal(await page.locator('.document-card:visible').count(),1);await search.fill('');}
 }
 if(section==='catalog/'){const filter=page.locator('.market-filters summary');await filter.click();assert.ok(await page.locator('.catalog-filter input[name=q]').isVisible(),'Filter input must be visible after opening');await filter.click();assert.ok(!(await page.locator('.catalog-filter input[name=q]').isVisible()),'Filter input must hide after closing');}
 assert.ok(await page.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth+2),'Overflow '+path+' '+width);
 if(width<=1050){const menu=page.locator('.mobile-nav summary');await menu.click();assert.ok(await page.locator('.mobile-nav nav a').first().isVisible());await menu.click();}
 await page.screenshot({path:'preview-screenshots/'+(root==='/en/'?'en':'fa')+'-'+(section.replace('/','')||'home')+'-'+width+'.png',fullPage:true});
 }
 }
 await page.close();
 }
}finally{await browser.close();}
