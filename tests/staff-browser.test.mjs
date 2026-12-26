// Real Chromium over loopback HTTPS; credentials/data generated for each run.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {startLocalPreview} from '../preview/staff-local.mjs';
const require=createRequire(new URL('../preview/package.json',import.meta.url));
const {chromium}=require('playwright');
async function browserPath(){
 if(process.env.CHROMIUM_PATH)return process.env.CHROMIUM_PATH;
 if(existsSync(chromium.executablePath()))return chromium.executablePath();
 if(process.platform==='linux'&&process.arch==='x64'){
  const mod=await import(pathToFileURL(require.resolve('@sparticuz/chromium')).href);
  return mod.default.executablePath();
 }
 throw new Error('Chromium unavailable; install Playwright Chromium or set CHROMIUM_PATH');
}


test('Chromium: seven roles/accounts, work lifecycle, isolation and responsive layout',async()=>{
 const local=await startLocalPreview();
 let browser;
 try{
  browser=await chromium.launch({executablePath:await browserPath(),headless:true,args:['--no-sandbox']});
  const sessions={};
  for(const [name,account] of Object.entries(local.accounts)){
   const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1280,height:800}});
   const page=await context.newPage();
   assert.equal((await page.goto(local.origin+'/staff/login')).status(),200);
   await page.locator('[name=email]').fill(account.email);
   await page.locator('[name=key]').fill(account.key);
   await Promise.all([page.waitForURL(local.origin+'/staff'),page.getByRole('button',{name:'ورود به محیط کار'}).click()]);
   assert.ok((await page.locator('h1').innerText()).length>0);
   const cookie=(await context.cookies()).find(c=>c.name==='__Host-diba_staff');
   assert.ok(cookie?.httpOnly&&cookie.secure&&cookie.sameSite==='Strict');
   assert.ok(!(await page.locator('body').innerText()).includes('FAKE_PRIVATE'));
   sessions[name]={context,page};
  }
  const m=sessions.manager.page,o=sessions.operator.page,o2=sessions.operator2.page,m2=sessions.manager2.page;
  for(const name of ['content','finance','viewer']){
   const page=sessions[name].page;
   assert.equal(await page.getByRole('link',{name:'ورود به کارتابل شخصی'}).count(),0);
   assert.equal((await page.goto(local.origin+'/staff/work')).status(),403);
  }
  await m.getByRole('link',{name:'ورود به کارتابل شخصی'}).click();
  await m.locator('[name=kind]').selectOption('case');
  await m.locator('[name=title]').fill('پرونده آزمایشی مرورگر');
  await m.locator('[name=summary]').fill('شرح نمونه ساختگی');
  await m.locator('[name=assignee]').selectOption(local.accounts.operator.id);
  await Promise.all([m.waitForURL(/\/staff\/work\/[a-f0-9-]{36}$/),m.getByRole('button',{name:'ایجاد و ارجاع'}).click()]);
  const url=m.url();
  assert.match(await m.locator('h1').innerText(),/پرونده آزمایشی/);
  assert.equal((await m2.goto(url)).status(),404);
  assert.equal((await o2.goto(url)).status(),404);
  assert.equal((await o.goto(url)).status(),200);
  await Promise.all([o.waitForNavigation(),o.getByRole('button',{name:'شروع',exact:true}).click()]);
  assert.match(await o.locator('body').innerText(),/در حال انجام/);
  // Reassignment takes effect before the previous assignee's next request.
  await m.reload();
  await m.locator('[name=assignee]').selectOption(local.accounts.operator2.id);
  await Promise.all([m.waitForNavigation(),m.getByRole('button',{name:'ارجاع مجدد'}).click()]);
  assert.equal((await o.goto(url)).status(),404);
  assert.equal((await o2.goto(url)).status(),200);
  await Promise.all([o2.waitForNavigation(),o2.getByRole('button',{name:'شروع',exact:true}).click()]);
  await Promise.all([o2.waitForNavigation(),o2.getByRole('button',{name:'ارسال برای بررسی'}).click()]);
  await m.reload();
  await Promise.all([m.waitForNavigation(),m.getByRole('button',{name:'بازگشت برای اصلاح'}).click()]);
  await o2.reload();
  await Promise.all([o2.waitForNavigation(),o2.getByRole('button',{name:'شروع',exact:true}).click()]);
  await Promise.all([o2.waitForNavigation(),o2.getByRole('button',{name:'ارسال برای بررسی'}).click()]);
  await m.reload();
  await Promise.all([m.waitForNavigation(),m.getByRole('button',{name:'تأیید',exact:true}).click()]);
  assert.match(await m.locator('body').innerText(),/تأییدشده/);
  assert.equal(local.sqlite.prepare('SELECT stage FROM staff_work_items').get().stage,'approved');
  assert.equal(local.sqlite.prepare('SELECT COUNT(*) n FROM staff_work_events').get().n,9);
  // Check mobile and desktop content does not overflow; logout revokes cookie.
  await m.goto(local.origin+'/staff');
  for(const width of [360,768,1280]){
   await m.setViewportSize({width,height:800});
   assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await m.setViewportSize({width:360,height:800});
  await m.getByRole('link',{name:'ورود به کارتابل شخصی'}).click();
  assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await m.goto(local.origin+'/staff');
  await Promise.all([m.waitForURL(local.origin+'/staff/login'),m.getByRole('button',{name:'خروج'}).click()]);
  assert.equal((await sessions.manager.context.cookies()).some(c=>c.name==='__Host-diba_staff'),false);
  await m.goto(local.origin+'/staff');assert.equal(m.url(),local.origin+'/staff/login');
 }finally{await browser?.close();await local.close();}
});
