// Actual local Cloudflare workerd + D1 runtime, no remote binding/credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
const {Miniflare}=createRequire(new URL('../preview/package.json',import.meta.url))('miniflare');
import {staffSchema} from '../src/admin-accounts-schema.js';
import {staffWorkSchema} from '../src/staff-work-schema.js';
import {syntheticDashboardSql,provisionSynthetic} from '../preview/staff-local.mjs';
const origin='https://staff-preview.example';
async function setup(){
 const mf=new Miniflare({
  modules:true,modulesRules:[{type:'ESModule',include:['**/*.js']}],scriptPath:resolve('src/staff-preview-worker.js'),modulesRoot:resolve('src'),
  compatibilityDate:'2026-07-30',
  d1Databases:{STAFF_PREVIEW_DB:'rc313-local-synthetic'},
  bindings:{STAFF_PREVIEW_ENABLED:'1',STAFF_PREVIEW_ORIGIN:origin,STAFF_RATE_KEY:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex')},
  d1Persist:false
 });
 try{
  await mf.ready;
  const db=await mf.getD1Database('STAFF_PREVIEW_DB');
  await db.batch([...staffSchema,...staffWorkSchema,...syntheticDashboardSql.split(';').map(s=>s.trim()).filter(Boolean)].map(s=>db.prepare(s)));
  const accounts=await provisionSynthetic(db);
  return {mf,db,accounts};
 }catch(e){await mf.dispose();throw e;}
}
const csrf=html=>html.match(/name="csrf" value="([a-f0-9]{64})"/)?.[1];
async function get(f,path,cookie=''){return f.mf.dispatchFetch(origin+path,{redirect:'manual',headers:cookie?{Cookie:cookie}:{}});}
async function post(f,path,body,cookie='',extra={}){
 return f.mf.dispatchFetch(origin+path,{redirect:'manual',method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded','CF-Connecting-IP':'203.0.113.17',...(cookie?{Cookie:cookie}:{}),...extra},body:new URLSearchParams(body).toString()});
}
async function login(f,name){
 const {email,key}=f.accounts[name];
 const r=await post(f,'/staff/login',{email,key});
 assert.equal(r.status,303,await r.text());
 const cookie=r.headers.get('Set-Cookie').split(';')[0];
 const d=await get(f,'/staff',cookie);
 assert.equal(d.status,200);
 return {cookie,csrf:csrf(await d.text())};
}
test('workerd/D1: full staff role and work flow, atomic revision and audit, isolation',async()=>{
 const f=await setup();
 try{
  const m=await login(f,'manager'),o=await login(f,'operator'),o2=await login(f,'operator2'),m2=await login(f,'manager2');
  for(const name of ['content','finance','viewer']){
   const u=await login(f,name);
   assert.equal((await get(f,'/staff/work',u.cookie)).status,403);
  }
  const created=await post(f,'/staff/work/create',{csrf:m.csrf,kind:'case',title:'آزمون D1 محلی',summary:'داده ساختگی',assignee:f.accounts.operator.id},m.cookie);
  assert.equal(created.status,303,await created.text());
  const path=created.headers.get('Location');
  assert.equal((await get(f,path,m2.cookie)).status,404);
  assert.equal((await get(f,path,o2.cookie)).status,404);
  const transition=(u,action,revision)=>post(f,path+'/transition',{csrf:u.csrf,action,revision:String(revision)},u.cookie);
  const raced=await Promise.all([transition(o,'start',1),transition(o,'start',1)]);
  assert.deepEqual(raced.map(r=>r.status).sort((a,b)=>a-b),[303,409]);
  assert.equal((await post(f,path+'/assign',{csrf:m.csrf,assignee:f.accounts.operator2.id,revision:'2'},m.cookie)).status,303);
  assert.equal((await get(f,path,o.cookie)).status,404);
  assert.equal((await transition(o,'submit',3)).status,409);
  assert.equal((await transition(o2,'start',3)).status,303);
  assert.equal((await transition(o2,'submit',4)).status,303);
  assert.equal((await transition(m,'return',5)).status,303);
  assert.equal((await transition(o2,'start',6)).status,303);
  assert.equal((await transition(o2,'submit',7)).status,303);
  assert.equal((await transition(m,'approve',8)).status,303);
  assert.match(await (await get(f,path,m.cookie)).text(),/تأییدشده/);
  const actual=await f.db.prepare('SELECT stage,revision FROM staff_work_items').first();
  assert.equal(actual.stage,'approved');assert.equal(actual.revision,9);
  assert.equal((await f.db.prepare('SELECT COUNT(*) n FROM staff_work_events').first()).n,9);
  assert.equal((await post(f,'/staff/logout',{csrf:m.csrf},m.cookie,{Origin:'https://evil.invalid'})).status,403);
  assert.equal((await post(f,'/staff/logout',{csrf:m.csrf},m.cookie)).status,303);
  assert.equal((await get(f,'/staff',m.cookie)).status,303);
 }finally{await f.mf.dispose();}
});
test('workerd/D1: failed credential limiter, cookie settings and disabled origin gate',async()=>{
 const f=await setup();
 try{
  assert.equal((await f.mf.dispatchFetch('https://wrong.example/staff/login')).status,404);
  const a=f.accounts.manager;
  for(let i=0;i<10;i++)assert.equal((await post(f,'/staff/login',{email:a.email,key:'0'.repeat(64)})).status,403);
  const limited=await post(f,'/staff/login',{email:a.email,key:a.key});
  assert.equal(limited.status,429);assert.ok(Number(limited.headers.get('Retry-After'))>0);
  assert.equal(limited.headers.get('Set-Cookie'),null);
  assert.equal((await f.db.prepare('SELECT attempts FROM admin_staff_login_limits').first()).attempts,10);
 }finally{await f.mf.dispose();}
});
