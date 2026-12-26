import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {staffSchema} from '../src/admin-accounts-schema.js';
import {createStaff,activateStaff,disableStaff} from '../src/admin-accounts.js';
import worker from '../src/staff-preview-worker.js';
const origin='https://staff-preview.example';
const actor={email:'dibamedia-admin',role:'admin'};
function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec('PRAGMA foreign_keys=ON');
 for(const stmt of staffSchema)sql.exec(stmt);
 // Minimal tables mirroring the columns observed in production source.
 sql.exec(`
 CREATE TABLE ip_catalog(status TEXT, private_notes TEXT);
 INSERT INTO ip_catalog VALUES('published','CATALOG_SECRET'),('draft','CATALOG_SECRET');
 CREATE TABLE inquiries(status TEXT,email TEXT);
 INSERT INTO inquiries VALUES('new','INQUIRY_SECRET'),('closed','INQUIRY_SECRET');
 CREATE TABLE crm_tasks(stage TEXT,notes TEXT);
 INSERT INTO crm_tasks VALUES('doing','TASK_SECRET');
 CREATE TABLE content(draft TEXT,published TEXT);
 INSERT INTO content VALUES('DRAFT_SECRET','PUBLIC_TEXT'),('DRAFT_SECRET',NULL);
 CREATE TABLE media(id TEXT,filename TEXT);
 INSERT INTO media VALUES('1','MEDIA_SECRET');
 CREATE TABLE crm_contract_installments(amount_minor INTEGER,notes TEXT);
 INSERT INTO crm_contract_installments VALUES(999999,'FINANCE_SECRET');
 CREATE TABLE crm_contract_payments(amount_minor INTEGER,notes TEXT);
 INSERT INTO crm_contract_payments VALUES(123456,'FINANCE_SECRET');
 CREATE TABLE site_updates(published TEXT,draft TEXT);
 INSERT INTO site_updates VALUES('NEWS','NEWS_SECRET'),(NULL,'NEWS_SECRET');
 `);
 const reads=[];
 const db={prepare(text){
  reads.push(text);
  const statement=(args=[])=>({bind:(...a)=>statement(a),run:async()=>({meta:{changes:Number(sql.prepare(text).run(...args).changes)}}),first:async()=>sql.prepare(text).get(...args)??null});
  return statement();
 },async batch(stmts){sql.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const env={STAFF_PREVIEW_ENABLED:'1',STAFF_PREVIEW_ORIGIN:origin,STAFF_PREVIEW_DB:db,STAFF_RATE_KEY:'f'.repeat(64)};
 return {sql,db,env,reads};
}
async function provision(db,role){
 const email=role+'@example.org';
 const account=await createStaff(db,actor,{email,display_name:role,role});
 await activateStaff(db,actor,account.id,1);
 return {...account,email};
}
const get=(path,cookie='',base=origin)=>new Request(base+path,{headers:cookie?{Cookie:cookie}:{}});
const post=(path,body,cookie='',extra={})=>new Request(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded','CF-Connecting-IP':'203.0.113.7',...(cookie?{Cookie:cookie}:{}),...extra},body:typeof body==='string'?body:new URLSearchParams(body)});
async function login(env,account){
 const r=await worker.fetch(post('/staff/login',{email:account.email,key:account.key}),env);
 assert.equal(r.status,303);assert.equal(r.headers.get('Location'),'/staff');
 return r.headers.get('Set-Cookie').split(';')[0];
}
test('preview is off by default, bound to exact origin and independent DB, refuses unknown routes',async()=>{
 const f=fixture();try{
 for(const env of [{...f.env,STAFF_PREVIEW_ENABLED:undefined},{...f.env,STAFF_PREVIEW_DB:undefined,CMS_DB:f.db},{...f.env,STAFF_PREVIEW_ORIGIN:'https://wrong.example'}]){
  assert.equal((await worker.fetch(get('/staff/login'),env)).status,404);
 }
 assert.equal((await worker.fetch(get('/staff/login','','http://staff-preview.example'),f.env)).status,404);
 for(const path of ['/admin','/admin/users','/staff/','/staff/login/','/staff/media','/staff?role=admin','/staff?x=1']){
  assert.equal((await worker.fetch(get(path),f.env)).status,404);
 }
 assert.equal(f.reads.length,0);
 }finally{f.sql.close();}
});
test('login rejects cross-origin, malformed, duplicate, oversized and query-injected fields',async()=>{
 const f=fixture();try{
 assert.equal((await worker.fetch(post('/staff/login',{email:'x',key:'x'},'',{Origin:'https://evil.example'}),f.env)).status,403);
 for(const body of ['email=a&email=b&key=x','email=a&key=x&role=admin','email=a','email='+('x'.repeat(2200))+'&key=x']){
  assert.equal((await worker.fetch(post('/staff/login',body),f.env)).status,400);
 }
 assert.equal((await worker.fetch(post('/staff/login','email=a&key=x','',{'Content-Type':'text/plain'}),f.env)).status,400);
 assert.equal(f.reads.length,0);
 }finally{f.sql.close();}
});
test('all five roles receive distinct aggregate-only dashboards and no administrator view',async()=>{
 const f=fixture();try{
 const roles={
  commercial_manager:['مدیر تجاری','آثار منتشرنشده',['ip_catalog']],
  commercial_operator:['کارشناس تجاری','کارهای باز',['inquiries','crm_tasks']],
  content_manager:['مدیر محتوا','رسانه‌های ثبت‌شده',['content','media']],
  finance_officer:['کارشناس مالی','پرداخت‌های ثبت‌شده',['crm_contract_installments','crm_contract_payments']],
  viewer:['ناظر','خبرهای منتشرشده',['ip_catalog','site_updates']]
 };
 for(const [role,[title,label,allowed]] of Object.entries(roles)){
  const a=await provision(f.db,role);
  const cookie=await login(f.env,a); f.reads.length=0;
  const r=await worker.fetch(get('/staff',cookie),f.env);
  assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/no-store/);
  assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
  const body=await r.text();
  assert.ok(body.includes(title));assert.ok(body.includes(label));
  assert.doesNotMatch(body,/SECRET|999999|123456|\/admin\//);
  const dashboardReads=f.reads.filter(x=>x.startsWith('SELECT COUNT(*) n FROM '));
  assert.ok(dashboardReads.length>=2);
  assert.ok(dashboardReads.every(x=>allowed.includes(x.match(/FROM (\w+)/)[1])));
  if(role==='viewer')assert.ok(dashboardReads.every(x=>x.includes('published')));
  assert.equal((await worker.fetch(post('/staff',{role:'admin'},cookie),f.env)).status,405);
  assert.equal((await worker.fetch(get('/admin/users',cookie),f.env)).status,404);
 }
 }finally{f.sql.close();}
});
test('session and CSRF are enforced end-to-end; admin cookie does not grant access',async()=>{
 const f=fixture();try{
 assert.equal((await worker.fetch(get('/staff'),f.env)).headers.get('Location'),'/staff/login');
 assert.equal((await worker.fetch(get('/staff','__Host-diba_admin='+'a'.repeat(64)),f.env)).headers.get('Location'),'/staff/login');
 const a=await provision(f.db,'content_manager');
 const cookie=await login(f.env,a);
 const html=await (await worker.fetch(get('/staff',cookie),f.env)).text();
 const csrf=html.match(/name="csrf" value="([a-f0-9]{64})"/)[1];
 assert.equal((await worker.fetch(get('/staff/logout',cookie),f.env)).status,405);
 assert.equal((await worker.fetch(post('/staff/logout',{csrf},cookie,{Origin:'https://evil.example'}),f.env)).status,403);
 assert.equal((await worker.fetch(post('/staff/logout',{csrf:'a'.repeat(64)},cookie),f.env)).status,403);
 const out=await worker.fetch(post('/staff/logout',{csrf},cookie),f.env);
 assert.equal(out.status,303);assert.match(out.headers.get('Set-Cookie'),/Max-Age=0/);
 assert.equal((await worker.fetch(get('/staff',cookie),f.env)).headers.get('Location'),'/staff/login');
 const cookie2=await login(f.env,a);await disableStaff(f.db,actor,a.id,2);
 assert.equal((await worker.fetch(get('/staff',cookie2),f.env)).headers.get('Location'),'/staff/login');
 }finally{f.sql.close();}
});
test('missing rate secret and database errors fail closed without internal data',async()=>{
 const f=fixture();try{
 const a=await provision(f.db,'finance_officer');
 const fail=await worker.fetch(post('/staff/login',{email:a.email,key:a.key}),{...f.env,STAFF_RATE_KEY:''});
 assert.equal(fail.status,503);assert.equal(fail.headers.get('Set-Cookie'),null);
 const cookie=await login(f.env,a);
 f.sql.exec('DROP TABLE crm_contract_payments');
 const r=await worker.fetch(get('/staff',cookie),f.env);
 assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/crm_contract_payments|SQLITE|FINANCE_SECRET/);
 }finally{f.sql.close();}
});
test('HTTP handler enforces rate limit and expired sessions cannot open dashboard',async()=>{
 const f=fixture();try{
 const a=await provision(f.db,'viewer');
 const cookie=await login(f.env,a);
 f.sql.exec("UPDATE admin_staff_sessions SET expires_at=datetime('now','-1 second')");
 assert.equal((await worker.fetch(get('/staff',cookie),f.env)).headers.get('Location'),'/staff/login');
 for(let i=0;i<9;i++){
  const r=await worker.fetch(post('/staff/login',{email:a.email,key:'0'.repeat(64)}),f.env);
  assert.equal(r.status,403);assert.equal(r.headers.get('Set-Cookie'),null);
 }
 const blocked=await worker.fetch(post('/staff/login',{email:a.email,key:a.key}),f.env);
 assert.equal(blocked.status,429);assert.ok(Number(blocked.headers.get('Retry-After'))>=1);
 assert.equal(blocked.headers.get('Set-Cookie'),null);
 }finally{f.sql.close();}
});
