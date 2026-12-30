import {operationalSchema} from '../src/staff-operational.js';
import {businessSchema} from '../src/staff-business.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {staffSchema} from '../src/admin-accounts-schema.js';
import {createStaff,activateStaff,disableStaff,rotateStaffKey} from '../src/admin-accounts.js';
import worker from '../src/staff-preview-worker.js';
import {staffIdentity} from '../src/admin-staff-auth.js';
import {staffWorkSchema} from '../src/staff-work-schema.js';
import {recordsSchema} from '../src/staff-records.js';
import {projectSchema} from '../src/staff-project.js';
import {extensionSchema} from '../src/staff-extensions.js';
import {ownerClaimSchema} from '../src/staff-owner-claim.js';
import {createWork,listWork,transitionWork,workDetail} from '../src/staff-work.js';
const origin='https://staff-preview.example';
const actor={email:'dibamedia-admin',role:'admin'};
function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec('PRAGMA foreign_keys=ON');
 for(const stmt of [...staffSchema,...staffWorkSchema,...recordsSchema,...projectSchema,...ownerClaimSchema,...extensionSchema,...businessSchema,...operationalSchema])sql.exec(stmt);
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
 let batchQueue=Promise.resolve();
 const db={prepare(text){
  reads.push(text);
  const statement=(args=[])=>({bind:(...a)=>statement(a),run:async()=>({meta:{changes:Number(sql.prepare(text).run(...args).changes)}}),first:async()=>sql.prepare(text).get(...args)??null,all:async()=>({results:sql.prepare(text).all(...args)})});
  return statement();
 },batch(stmts){const operation=batchQueue.then(async()=>{sql.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}});batchQueue=operation.catch(()=>{});return operation;}};
 const env={STAFF_PREVIEW_ENABLED:'1',STAFF_PREVIEW_ORIGIN:origin,STAFF_PREVIEW_DB:db,STAFF_RATE_KEY:'f'.repeat(64)};
 return {sql,db,env,reads};
}
async function provision(db,role,suffix=''){
 const email=role+suffix+'@example.org';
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
 for(const path of ['/admin','/admin/users','/staff/unknown','/staff?role=admin','/staff?x=1']){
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
  commercial_manager:['مدیر تجاری','فرصت‌های تجاری باز',['staging_crm_opportunities','staging_crm_customers','staging_finance_cases','staging_finance_payments']],
  commercial_operator:['کارشناس تجاری','تخصیص‌یافته',['staging_crm_opportunities']],
  content_manager:['مدیر محتوا','رسانه‌های ثبت‌شده',['staging_records','staging_media_assets']],
  finance_officer:['کارشناس مالی','پرداخت‌های ثبت‌شده',['staging_finance_cases','staging_finance_payments']],
  viewer:['ناظر','خبرهای منتشرشده',['staging_records']]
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
 f.sql.exec('DROP TABLE staging_finance_payments');
 const r=await worker.fetch(get('/staff',cookie),f.env);
 assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/staging_finance_payments|SQLITE|FINANCE_SECRET/);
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

async function staff(f,role,suffix=''){
 const account=await provision(f.db,role,suffix);
 const cookie=await login(f.env,account);
 const identity=await staffIdentity(f.db,get('/staff',cookie));
 return {...account,cookie,csrf:identity.csrf,identity};
}
const itemUrl=id=>'/staff/work/'+id;
const act=(f,u,id,action,revision)=>worker.fetch(post(itemUrl(id)+'/transition',{csrf:u.csrf,action,revision:String(revision)},u.cookie),f.env);
const assign=(f,u,id,assignee,revision)=>worker.fetch(post(itemUrl(id)+'/assign',{csrf:u.csrf,assignee,revision:String(revision)},u.cookie),f.env);
async function make(f,u,assignee,title='پرونده نمونه',kind='case',summary='شرح نمونه'){
 const r=await worker.fetch(post('/staff/work/create',{csrf:u.csrf,title,summary,kind,assignee},u.cookie),f.env);
 assert.equal(r.status,303);
 return r.headers.get('Location').split('/').pop();
}
test('manager creates and assigns a case; operator submits; manager returns and approves',async()=>{
 const f=fixture();try{
 const m=await staff(f,'commercial_manager'),o=await staff(f,'commercial_operator');
 const id=await make(f,m,o.id,'<script>alert(1)</script>','case','شرح محرمانه آزمایشی');
 const desk=await worker.fetch(get('/staff/work',o.cookie),f.env);
 assert.equal(desk.status,200);assert.match(await desk.text(),/&lt;script&gt;/);
 const detail=await worker.fetch(get(itemUrl(id),o.cookie),f.env);
 const html=await detail.text();
 assert.match(html,/شرح محرمانه آزمایشی/);assert.doesNotMatch(html,/<script>|sessionDigest|<option/);
 assert.equal((await act(f,o,id,'submit',1)).status,409);
 assert.equal((await act(f,o,id,'start',1)).status,303);
 assert.equal((await act(f,o,id,'start',1)).status,409);
 assert.equal((await act(f,o,id,'submit',2)).status,303);
 assert.equal((await act(f,m,id,'return',3)).status,303);
 assert.equal((await act(f,o,id,'start',4)).status,303);
 assert.equal((await act(f,o,id,'submit',5)).status,303);
 assert.equal((await act(f,m,id,'approve',6)).status,303);
 assert.equal((await act(f,m,id,'return',7)).status,409);
 const row=f.sql.prepare('SELECT stage,revision FROM staff_work_items WHERE id=?').get(id);
 assert.equal(row.stage,'approved');assert.equal(row.revision,7);
 const events=f.sql.prepare('SELECT action,item_revision FROM staff_work_events WHERE item_id=? ORDER BY item_revision').all(id);
 assert.deepEqual(events.map(e=>e.action),['create','start','submit','return','start','submit','approve']);
 assert.deepEqual(events.map(e=>e.item_revision),[1,2,3,4,5,6,7]);
 }finally{f.sql.close();}
});
test('row-level isolation: unrelated managers and operators cannot read, mutate or reassign; reassignment revokes old scope',async()=>{
 const f=fixture();try{
 const m=await staff(f,'commercial_manager','1'),m2=await staff(f,'commercial_manager','2'),o=await staff(f,'commercial_operator','1'),o2=await staff(f,'commercial_operator','2');
 const id=await make(f,m,o.id,'FIRST_PRIVATE','task');
 const other=await make(f,m2,o2.id,'SECOND_PRIVATE','task');
 assert.doesNotMatch(await (await worker.fetch(get('/staff/work',m.cookie),f.env)).text(),/SECOND_PRIVATE/);
 for(const u of [m2,o2]){
  assert.equal((await worker.fetch(get(itemUrl(id),u.cookie),f.env)).status,404);
  assert.equal((await act(f,u,id,'start',1)).status,409);
 }
 assert.equal((await assign(f,m2,id,o2.id,1)).status,409);
 assert.equal((await act(f,m,other,'approve',1)).status,409);
 assert.equal((await assign(f,o,id,o2.id,1)).status,403);
 assert.equal((await act(f,o,id,'start',1)).status,303);
 assert.equal((await assign(f,m,id,o2.id,2)).status,303);
 assert.equal((await worker.fetch(get(itemUrl(id),o.cookie),f.env)).status,404);
 assert.equal((await act(f,o,id,'submit',3)).status,409);
 assert.doesNotMatch(await (await worker.fetch(get('/staff/work',o.cookie),f.env)).text(),/FIRST_PRIVATE/);
 const reassigned=await workDetail(f.db,o2.identity,id);
 assert.equal(reassigned.stage,'assigned');
 assert.deepEqual(reassigned.history.map(e=>e.action),['reassign']);
 assert.equal((await assign(f,m,id,o2.id,3)).status,409);
 assert.equal((await act(f,o2,id,'start',3)).status,303);
 }finally{f.sql.close();}
});
test('non-commercial roles are denied and manager can only assign active operators',async()=>{
 const f=fixture();try{
 const m=await staff(f,'commercial_manager'),op=await staff(f,'commercial_operator'),c=await staff(f,'content_manager'),v=await staff(f,'viewer'),finance=await staff(f,'finance_officer');
 const id=await make(f,m,op.id);
 for(const u of [c,v,finance]){
  assert.equal((await worker.fetch(get('/staff/work',u.cookie),f.env)).status,403);
  assert.equal((await worker.fetch(get(itemUrl(id),u.cookie),f.env)).status,403);
  assert.equal((await act(f,u,id,'start',1)).status,403);
 }
 const payload={title:'test',summary:'test',kind:'task',assignee:c.id};
 assert.equal((await createWork(f.db,m.identity,payload)).changed,false);
 assert.equal((await createWork(f.db,op.identity,{...payload,assignee:op.id})).changed,false);
 await disableStaff(f.db,actor,op.id,2);
 assert.equal((await createWork(f.db,m.identity,{...payload,assignee:op.id})).changed,false);
 assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM staff_work_items').get().n,1);
 }finally{f.sql.close();}
});
test('work mutation rechecks session in SQL, denies tampered forms, CSRF, invalid and stale revisions',async()=>{
 const f=fixture();try{
 const m=await staff(f,'commercial_manager'),o=await staff(f,'commercial_operator');
 const id=await make(f,m,o.id);
 const wrong=await worker.fetch(post(itemUrl(id)+'/transition',{csrf:'a'.repeat(64),action:'start',revision:'1'},o.cookie),f.env);
 assert.equal(wrong.status,403);
 assert.equal((await worker.fetch(post(itemUrl(id)+'/transition',{csrf:o.csrf,action:'start',revision:'1',actor_id:m.id},o.cookie),f.env)).status,400);
 assert.equal((await worker.fetch(post(itemUrl(id)+'/transition',{csrf:o.csrf,action:'start',revision:'1'},o.cookie,{Origin:'https://evil.example'}),f.env)).status,403);
 assert.equal((await act(f,o,id,'start','999999999999999999999')).status,409);
 assert.equal((await act(f,o,id,'approve',1)).status,409);
 assert.equal((await act(f,m,id,'start',1)).status,409);
 const rotated=await rotateStaffKey(f.db,actor,o.id,2);
 assert.equal(rotated.changed,true);
 assert.equal((await transitionWork(f.db,o.identity,id,{action:'start',revision:'1'})).changed,false);
 assert.deepEqual(await listWork(f.db,o.identity),[]);
 assert.equal(await workDetail(f.db,o.identity,id),null);
 assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM staff_work_events').get().n,1);
 assert.equal((await worker.fetch(get(itemUrl(id),o.cookie),f.env)).headers.get('Location'),'/staff/login');
 }finally{f.sql.close();}
});
test('duplicate concurrent revision can create only one history event; batch rollback preserves record state',async()=>{
 const f=fixture();try{
 const m=await staff(f,'commercial_manager'),o=await staff(f,'commercial_operator');
 const id=await make(f,m,o.id);
 // Execute SQLite calls synchronously within serialized local batches;
 // competing requests carry the same revision and only one may commit.
 const [a,b]=await Promise.all([act(f,o,id,'start',1),act(f,o,id,'start',1)]);
 assert.deepEqual([a.status,b.status].sort((x,y)=>x-y),[303,409]);
 f.sql.exec("CREATE TRIGGER reject_work_update BEFORE UPDATE ON staff_work_items BEGIN SELECT RAISE(ABORT,'test failure'); END");
 assert.equal((await act(f,o,id,'submit',2)).status,503);
 assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM staff_work_events').get().n,2);
 assert.equal(f.sql.prepare('SELECT stage FROM staff_work_items WHERE id=?').get(id).stage,'in_progress');
 }finally{f.sql.close();}
});

test('RC3.16 official staging management: fail closed, lifecycle, CSRF and staff role isolation',async()=>{
 const f=fixture(),base='/staff/manage',adminKey=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
 try{
  assert.equal((await worker.fetch(get(base),f.env)).status,404);
  assert.equal((await worker.fetch(get(base),{...f.env,CMS_ADMIN_KEY:adminKey})).status,404);
  const env={...f.env,STAFF_STAGING_ADMIN_KEY:adminKey};
  assert.equal((await worker.fetch(get(base),{...env,CMS_DB:f.db})).status,404);
  assert.equal((await worker.fetch(get(base),{...env,STAFF_STAGING_ADMIN_KEY:env.STAFF_RATE_KEY})).status,404);
  assert.equal((await worker.fetch(get(base,'','https://foreign.example'),env)).status,404);
  assert.equal((await worker.fetch(get('/admin/users'),env)).status,404);
  assert.equal((await worker.fetch(get(base),env)).status,200);
  assert.equal((await worker.fetch(post(base+'/login',{key:adminKey},'',{Origin:'https://foreign.example'}),env)).status,403);
  assert.equal((await worker.fetch(post(base+'/login',{key:'0'.repeat(64)}),env)).status,403);
  assert.equal((await worker.fetch(post(base+'/create',{csrf:'0'.repeat(64),email:'test@example.invalid',display_name:'test',role:'viewer'}),env)).status,403);
  const signed=await worker.fetch(post(base+'/login',{key:adminKey}),env);
  assert.equal(signed.status,303);
  const ac=signed.headers.get('Set-Cookie').split(';')[0];
  const list=await worker.fetch(get(base,ac),env);
  assert.equal(list.status,200);
  assert.match(list.headers.get('Cache-Control'),/no-store/);
  const csrf=(await list.text()).match(/name="csrf" value="([a-f0-9]{64})"/)[1];
  const create=(email,token=csrf)=>worker.fetch(post(base+'/create',{csrf:token,email,display_name:'Test',role:'commercial_manager'},ac),env);
  assert.equal((await create('test@example.org')).status,400);
  assert.equal((await create('test@example.invalid','0'.repeat(64))).status,403);
  const created=await create('test@example.invalid');
  assert.equal(created.status,200);
  const key=(await created.text()).match(/<code dir="ltr">([a-f0-9]{64})<\/code>/)[1];
  const row=f.sql.prepare("SELECT id,status,revision FROM admin_staff WHERE email='test@example.invalid'").get();
  assert.equal(row.status,'disabled');
  assert.equal((await worker.fetch(post('/staff/login',{email:'test@example.invalid',key}),env)).status,403);
  const mutate=(action,revision,extra={})=>worker.fetch(post(base+'/'+action,{csrf,id:row.id,revision:String(revision),...extra},ac),env);
  assert.equal((await mutate('activate',1)).status,303);
  assert.equal((await mutate('activate',1)).status,409);
  const staff=await login(env,{email:'test@example.invalid',key});
  assert.equal((await worker.fetch(get('/staff/work',staff),env)).status,200);
  assert.equal((await worker.fetch(get(base,staff),env)).status,200);
  assert.equal((await worker.fetch(post(base+'/disable',{csrf,id:row.id,revision:'2'},staff),env)).status,403);
  assert.equal((await worker.fetch(get('/staff/work',ac),env)).status,303);
  const rotate=await mutate('rotate',2,{confirm_rotate:'yes'});
  assert.equal(rotate.status,200);
  const key2=(await rotate.text()).match(/<code dir="ltr">([a-f0-9]{64})<\/code>/)[1];
  assert.notEqual(key,key2);
  assert.equal((await worker.fetch(get('/staff/work',staff),env)).status,303);
  assert.equal((await worker.fetch(post('/staff/login',{email:'test@example.invalid',key}),env)).status,403);
  const fresh=await login(env,{email:'test@example.invalid',key:key2});
  assert.equal((await mutate('disable',3)).status,303);
  assert.equal((await worker.fetch(get('/staff/work',fresh),env)).status,303);
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM admin_staff_audit').get().n,4);
  const outsider=await createStaff(f.db,actor,{email:'real@example.org',display_name:'Other',role:'viewer'});
  assert.equal((await worker.fetch(post(base+'/activate',{csrf,id:outsider.id,revision:'1'},ac),env)).status,404);
  assert.doesNotMatch(await (await worker.fetch(get(base,ac),env)).text(),/real@example.org|credential_digest/);
  assert.equal((await worker.fetch(post(base+'/logout',{csrf},ac),env)).status,303);
 }finally{f.sql.close();}
});

test('staging root and canonical GET links redirect without touching data; other requests stay closed',async()=>{
 const f=fixture();try{
 for(const [path,location] of [['/','/staff/login'],['/staff/login/','/staff/login'],['/staff/','/staff']]){
  const r=await worker.fetch(get(path),f.env);
  assert.equal(r.status,303);assert.equal(r.headers.get('Location'),location);
  assert.equal((await worker.fetch(post(path,{}),f.env)).status,404);
  assert.equal((await worker.fetch(get(path+'?x=1'),f.env)).status,404);
  assert.equal((await worker.fetch(get(path,'','https://foreign.example'),f.env)).status,404);
 }
 assert.equal((await worker.fetch(get('/staff/manage'),f.env)).status,404);
 assert.equal((await worker.fetch(get('/staff/login'),f.env)).status,200);
 assert.equal(f.reads.length,0);
 }finally{f.sql.close();}
});


test('RC3.19 work dashboard counts only the staff member scoped records and links public documents',async()=>{
 const f=fixture();try{
  const m=await provision(f.db,'commercial_manager','a');
  const m2=await provision(f.db,'commercial_manager','b');
  const op=await provision(f.db,'commercial_operator','a');
  const other=await provision(f.db,'commercial_operator','b');
  const mc=await login(f.env,m),m2c=await login(f.env,m2),oc=await login(f.env,op),otherc=await login(f.env,other);
  const mu=await staffIdentity(f.db,get('/staff',mc)),mu2=await staffIdentity(f.db,get('/staff',m2c));
  for(const [u,a] of [[mu,op],[mu,op],[mu2,other]]){
   assert.equal((await createWork(f.db,u,{title:'PRIVATE_RECORD',summary:'PRIVATE_RECORD',kind:'task',assignee:a.id})).changed,true);
  }
  const count=async(cookie,n)=>{
   const r=await worker.fetch(get('/staff',cookie),f.env);assert.equal(r.status,200);
   const html=await r.text();
   assert.ok(html.includes('data-work-stage="assigned"><span>تخصیص‌یافته</span><strong class="value">'+n.toLocaleString('fa-IR')+'</strong>'));
   assert.ok(html.includes('https://dibamedia-site.tarkhani-saeid.workers.dev/documents/'));
   assert.doesNotMatch(html,/PRIVATE_RECORD/);
  };
  await count(mc,2);await count(m2c,1);await count(oc,2);await count(otherc,1);
 }finally{f.sql.close();}
});

test('Known GET entry paths canonicalize referral and trailing slash without data access',async()=>{
 const f=fixture();try{
 const q='?utm_source=chatgpt.com';
 const entries=['/staff/login','/staff','/staff/work','/staff/project','/staff/manage','/staff/manage/project','/staff/manage/claim',...['members','contracts','catalog','content'].map(k=>'/staff/records/'+k)];
 for(const path of ['/',...entries,...entries.map(p=>p+'/')]){
  const target=path==='/'?'/staff/login':path.replace(/\/$/,'');
  const r=await worker.fetch(get(path+q),f.env);
  assert.equal(r.status,303);assert.equal(r.headers.get('Location'),target);
  assert.equal((await worker.fetch(post(path+q,{}),f.env)).status,404);
  assert.equal((await worker.fetch(get(path+q,'','https://foreign.example'),f.env)).status,404);
  for(const bad of ['?utm_source=other',q+'&x=1',q+'&utm_source=chatgpt.com'])assert.equal((await worker.fetch(get(path+bad),f.env)).status,404);
  if(path!==target)assert.equal((await worker.fetch(get(path),f.env)).headers.get('Location'),target);
 }
 for(const path of ['/staff/work/create','/staff/manage/login','/admin/users'])assert.equal((await worker.fetch(get(path+q),f.env)).status,404);
 const page=await worker.fetch(get('/staff/login'),f.env);
 assert.equal(page.status,200);assert.match(await page.text(),/href="\/staff\/manage\/claim"/);
 assert.equal(f.reads.length,0);
 }finally{f.sql.close();}
});

test('RC3.20 staging records: owner scope, publish isolation, cross-role denial, revision and CSRF',async()=>{
 const f=fixture();try{
 const a=await provision(f.db,'content_manager','a'),b=await provision(f.db,'content_manager','b'),v=await provision(f.db,'viewer'),m=await provision(f.db,'commercial_manager');
 const ac=await login(f.env,a),bc=await login(f.env,b),vc=await login(f.env,v),mc=await login(f.env,m);
 const csrf=async c=>(await (await worker.fetch(get('/staff',c),f.env)).text()).match(/name="csrf" value="([a-f0-9]{64})"/)[1];
 const form={csrf:await csrf(ac),title:'RC320 example draft',description:'Synthetic <script> record'};
 assert.equal((await worker.fetch(post('/staff/records/catalog/create',form,ac),f.env)).status,303);
 const row=f.sql.prepare('SELECT id,revision FROM staging_records').get();
 assert.equal((await (await worker.fetch(get('/staff/records/catalog',vc),f.env)).text()).includes('RC320 example draft'),false);
 assert.equal((await (await worker.fetch(get('/staff/records/catalog',bc),f.env)).text()).includes('RC320 example draft'),false);
 assert.equal((await worker.fetch(get('/staff/records/contracts',vc),f.env)).status,403);
 assert.equal((await worker.fetch(post('/staff/records/catalog/'+row.id+'/state',{csrf:await csrf(bc),revision:'1',state:'published'},bc),f.env)).status,409);
 assert.equal((await worker.fetch(post('/staff/records/catalog/'+row.id+'/state',{csrf:'0'.repeat(64),revision:'1',state:'published'},ac),f.env)).status,403);
 assert.equal((await worker.fetch(post('/staff/records/catalog/'+row.id+'/state',{csrf:form.csrf,revision:'1',state:'published'},ac),f.env)).status,303);
 assert.equal((await worker.fetch(post('/staff/records/catalog/'+row.id+'/state',{csrf:form.csrf,revision:'1',state:'withdrawn'},ac),f.env)).status,409);
 const visible=await (await worker.fetch(get('/staff/records/catalog',vc),f.env)).text();
 assert.match(visible,/RC320 example draft/);assert.match(visible,/&lt;script&gt;/);assert.doesNotMatch(visible,/<script>/);
 assert.equal((await worker.fetch(post('/staff/records/catalog/create',{...form,csrf:await csrf(mc)},mc),f.env)).status,409);
 assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM staging_record_events').get().n,2);
 }finally{f.sql.close();}
});

test('RC3.21 owner project journal, role-specific dashboard and write guards',async()=>{
 const f=fixture();try{
 const env={...f.env,STAFF_STAGING_ADMIN_KEY:'a'.repeat(64)};
 const r=await worker.fetch(post('/staff/manage/login',{key:env.STAFF_STAGING_ADMIN_KEY}),env);
 assert.equal(r.status,303);
 const owner=r.headers.get('Set-Cookie').split(';')[0];
 const page=await worker.fetch(get('/staff/manage/project',owner),env);
 assert.equal(page.status,200);
 const csrf=(await page.text()).match(/name="csrf" value="([a-f0-9]{64})"/)[1];
 const data={csrf,title:'Verified milestone <script>',summary:'Actual project update',kind:'verification',status:'done',evidence:'CI 123',event_date:'2026-12-29'};
 assert.equal((await worker.fetch(post('/staff/manage/project',{...data,csrf:'0'.repeat(64)},owner),env)).status,403);
 assert.equal((await worker.fetch(post('/staff/manage/project',{...data,event_date:'2026-02-30'},owner),env)).status,400);
 assert.equal((await worker.fetch(post('/staff/manage/project',data,owner),env)).status,303);
 const m=await provision(f.db,'commercial_manager'),v=await provision(f.db,'viewer');
 const mc=await login(env,m),vc=await login(env,v);
 const dash=await worker.fetch(get('/staff',mc),env);assert.equal(dash.status,200);const html=await dash.text();
 assert.match(html,/Verified milestone &lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
 assert.match(html,/پرونده‌های ثبت‌شده/);
 assert.equal((await worker.fetch(get('/staff/project',vc),env)).status,403);
 assert.equal((await worker.fetch(post('/staff/manage/project',data,mc),env)).status,403);
 assert.equal((await worker.fetch(get('/staff/project'),env)).status,303);
 assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM staging_project_updates').get().n,1);
 }finally{f.sql.close();}
});

test('RC3.22 one-time owner handover rejects bad origin, invalid/expired code, and replay',async()=>{
 const f=fixture();try{
 const code='b'.repeat(64),key='a'.repeat(64);
 const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))).toString('hex');
 const env={...f.env,STAFF_STAGING_ADMIN_KEY:key,STAFF_OWNER_CLAIM:JSON.stringify({digest,expires:Date.now()+60000})};
 const path='/staff/manage/claim';
 assert.equal((await worker.fetch(get(path),{...env,STAFF_OWNER_CLAIM:undefined})).status,404);
 assert.equal((await worker.fetch(get(path),{...env,STAFF_OWNER_CLAIM:JSON.stringify({digest,expires:Date.now()-1000})})).status,404);
 const formPage=await worker.fetch(get(path),env);
 assert.equal(formPage.status,200);
 assert.equal(formPage.headers.get('Referrer-Policy'),'same-origin');
 assert.equal((await worker.fetch(post(path,{code},'',{Origin:'null'}),env)).status,403);
 assert.equal((await worker.fetch(post(path,{code:'c'.repeat(64)}),env)).status,403);
 assert.equal((await worker.fetch(post(path,{code},'',{Origin:'https://foreign.example'}),env)).status,403);
 const x=await worker.fetch(post(path,{code}),env);
 assert.equal(x.status,200);assert.match(x.headers.get('Cache-Control'),/no-store/);
 assert.ok((await x.text()).includes(key));
 const cookie=x.headers.get('Set-Cookie').split(';')[0];
 assert.equal((await worker.fetch(get('/staff/manage/project',cookie),env)).status,200);
 assert.equal((await worker.fetch(post(path,{code}),env)).status,410);
 assert.equal((await worker.fetch(get(path),env)).status,410);
 assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM staging_owner_claims').get().n,1);
 }finally{f.sql.close();}
});

test('RC3.23 normal passwords, owner login, manager recovery and role changes',async()=>{
 const f=fixture(),base='/staff/manage',key='a'.repeat(64),owner='OwnerPassword-test-2026!';
 try{
 const env={...f.env,STAFF_STAGING_ADMIN_KEY:key,STAFF_OWNER_PASSWORD:owner};
 assert.equal((await worker.fetch(post(base+'/login',{key:'wrong-owner-password'}),env)).status,403);
 const signed=await worker.fetch(post(base+'/login',{key:owner}),env);
 assert.equal(signed.status,303);
 const ac=signed.headers.get('Set-Cookie').split(';')[0];
 const page=await worker.fetch(get(base,ac),env);
 const html=await page.text();assert.match(html,/create-password/);
 const csrf=html.match(/name="csrf" value="([a-f0-9]{64})"/)[1];
 const password='Temporary-Persian-2026!',email='normal@example.invalid';
 const d={csrf,email,display_name:'Normal account',role:'viewer',password};
 assert.equal((await worker.fetch(post(base+'/create-password',{...d,password:'short'},ac),env)).status,400);
 assert.equal((await worker.fetch(post(base+'/create-password',d),env)).status,403);
 assert.equal((await worker.fetch(post(base+'/create-password',d,ac),env)).status,303);
 const row=f.sql.prepare('SELECT id,status,revision,credential_digest FROM admin_staff WHERE email=?').get(email);
 assert.equal(row.status,'active');assert.match(row.credential_digest,/^p1\$/);assert.notEqual(row.credential_digest,password);
 const staff=await login(env,{email,key:password});
 assert.equal((await worker.fetch(get('/staff',staff),env)).status,200);
 assert.equal((await worker.fetch(get('/staff/work',staff),env)).status,403);
 const mutate=(action,revision,more)=>worker.fetch(post(base+'/'+action,{csrf,id:row.id,revision:String(revision),...more},ac),env);
 assert.equal((await mutate('role',row.revision,{role:'commercial_manager'})).status,303);
 assert.equal((await worker.fetch(get('/staff',staff),env)).status,303);
 const promoted=await login(env,{email,key:password});
 assert.equal((await worker.fetch(get('/staff/work',promoted),env)).status,200);
 const next='New-password-2026!';
 assert.equal((await mutate('reset-password',row.revision+1,{password:next})).status,303);
 assert.equal((await worker.fetch(get('/staff',promoted),env)).status,303);
 assert.equal((await worker.fetch(post('/staff/login',{email,key:password}),env)).status,403);
 const fresh=await login(env,{email,key:next});
 assert.equal((await worker.fetch(get('/staff/work',fresh),env)).status,200);
 assert.equal((await worker.fetch(get('/staff/forgot'),env)).status,200);
 }finally{f.sql.close();}
});

test('RC3.25 record details, editing, revision history and owner/CSRF boundaries',async()=>{
 const f=fixture();try{
 const a=await provision(f.db,'content_manager','edit-a'),b=await provision(f.db,'content_manager','edit-b'),v=await provision(f.db,'viewer');
 const ac=await login(f.env,a),bc=await login(f.env,b),vc=await login(f.env,v);
 const csrf=async c=>(await (await worker.fetch(get('/staff',c),f.env)).text()).match(/name="csrf" value="([a-f0-9]{64})"/)[1];
 const base='/staff/records/catalog', token=await csrf(ac);
 assert.equal((await worker.fetch(post(base+'/create',{csrf:token,title:'Before',description:'Original'},ac),f.env)).status,303);
 const {id}=f.sql.prepare('SELECT id FROM staging_records').get();
 const detail=base+'/'+id,form={csrf:token,revision:'1',title:'After <script>',description:'Edited description'};
 const page=await worker.fetch(get(detail,ac),f.env);assert.equal(page.status,200);assert.match(await page.text(),/تاریخچه تغییرات/);
 assert.equal((await worker.fetch(get(detail,bc),f.env)).status,404);
 assert.equal((await worker.fetch(get(detail,vc),f.env)).status,404);
 assert.equal((await worker.fetch(post(detail+'/edit',{...form,csrf:await csrf(bc)},bc),f.env)).status,409);
 assert.equal((await worker.fetch(post(detail+'/edit',{...form,csrf:'0'.repeat(64)},ac),f.env)).status,403);
 const res=await worker.fetch(post(detail+'/edit',form,ac),f.env);assert.equal(res.status,303);assert.equal(res.headers.get('Location'),detail);
 assert.equal((await worker.fetch(post(detail+'/edit',form,ac),f.env)).status,409);
 const h=await (await worker.fetch(get(detail,ac),f.env)).text();assert.match(h,/After &lt;script&gt;/);assert.doesNotMatch(h,/<script>/);assert.match(h,/ویرایش شرح و عنوان/);
 assert.equal(f.sql.prepare('SELECT revision FROM staging_records').get().revision,2);
 assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM staging_record_events').get().n,2);
 }finally{f.sql.close();}
});

test('RC3.26 contract metadata, deadlines, bilingual editor, media upload and publication scope',async()=>{
 const f=fixture();try{
 const m=await provision(f.db,'commercial_manager','contract'),c=await provision(f.db,'content_manager','editor'),v=await provision(f.db,'viewer','media');
 const mc=await login(f.env,m),cc=await login(f.env,c),vc=await login(f.env,v);
 const csrf=async cookie=>(await (await worker.fetch(get('/staff',cookie),f.env)).text()).match(/name="csrf" value="([a-f0-9]{64})"/)[1];
 const mt=await csrf(mc),ct=await csrf(cc),vt=await csrf(vc);
 const create=async (kind,token,cookie)=>{assert.equal((await worker.fetch(post('/staff/records/'+kind+'/create',{csrf:token,title:'Sample '+kind,description:'Synthetic'},cookie),f.env)).status,303);return f.sql.prepare('SELECT id FROM staging_records WHERE kind=?').get(kind).id};
 const cid=await create('contracts',mt,mc),base='/staff/records/contracts/'+cid;
 const contract={csrf:mt,revision:'1',party:'Sample party',number:'QA-1',start:'2026-12-30',end:'2027-01-31',currency:'IRT',amount:'1000',notes:'Terms',document_url:''};
 assert.equal((await worker.fetch(post(base+'/details',{...contract,end:'2026-01-01'},mc),f.env)).status,409);
 assert.equal((await worker.fetch(post(base+'/details',{...contract,csrf:ct},cc),f.env)).status,403);
 assert.equal((await worker.fetch(post(base+'/details',contract,mc),f.env)).status,303);
 assert.equal((await worker.fetch(post(base+'/details',contract,mc),f.env)).status,409);
 const obligation={csrf:mt,revision:'2',action:'add',item:'',title:'Delivery',who:'Sample manager',due:'2027-01-15'};
 assert.equal((await worker.fetch(post(base+'/obligation',obligation,mc),f.env)).status,303);
 const item=JSON.parse(f.sql.prepare('SELECT payload FROM staging_record_details WHERE record_id=?').get(cid).payload).obligations[0].id;
 assert.equal((await worker.fetch(post(base+'/obligation',{...obligation,revision:'3',action:'toggle',item},mc),f.env)).status,303);
 assert.match(await (await worker.fetch(get(base,mc),f.env)).text(),/انجام‌شده/);
 assert.equal((await worker.fetch(get('/staff/media',mc),f.env)).status,403);
 const form=new FormData();form.set('csrf',ct);form.set('title','QA image');form.set('alt_fa','تصویر آزمایشی');form.set('alt_en','Sample image');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jr1sAAAAASUVORK5CYII=','base64');
 form.set('file',new Blob([png],{type:'image/png'}),'sample.png');
 const upload=new Request(origin+'/staff/media/upload',{method:'POST',headers:{Origin:origin,Cookie:cc},body:form});
 assert.equal((await worker.fetch(upload,f.env)).status,303);
 const aid=f.sql.prepare('SELECT id FROM staging_media_assets').get().id;
 assert.equal((await worker.fetch(post('/staff/media/edit',{csrf:ct,id:aid,revision:'1',title:'Updated QA image',alt_fa:'نمونه',alt_en:'Sample',archived:'0'},cc),f.env)).status,303);
 assert.equal((await worker.fetch(get('/staff/media/'+aid,vc),f.env)).status,404);
 const bin=await worker.fetch(get('/staff/media/'+aid,cc),f.env);assert.equal(bin.status,200);assert.deepEqual(Buffer.from(await bin.arrayBuffer()),png);
 assert.equal((await worker.fetch(post('/staff/media/link',{csrf:ct,title:'Unsafe',alt_fa:'',alt_en:'',url:'javascript:alert(1)'},cc),f.env)).status,409);
 const id=await create('content',ct,cc),p='/staff/records/content/'+id;
 const content={csrf:ct,revision:'1',title_fa:'عنوان',body_fa:'متن <script>',title_en:'English title',body_en:'English sample',section:'news',asset:aid};
 assert.equal((await worker.fetch(post(p+'/details',content,cc),f.env)).status,303);
 assert.equal((await worker.fetch(get(p+'/preview',vc),f.env)).status,404);
 const preview=await (await worker.fetch(get(p+'/preview',cc),f.env)).text();assert.match(preview,/English sample/);assert.match(preview,/&lt;script&gt;/);assert.doesNotMatch(preview,/<script>/);
 assert.equal((await worker.fetch(post(p+'/state',{csrf:ct,revision:'2',state:'published'},cc),f.env)).status,303);
 assert.equal((await worker.fetch(get(p+'/preview',vc),f.env)).status,200);
 assert.equal((await worker.fetch(get('/staff/media/'+aid,vc),f.env)).status,200);
 assert.equal((await worker.fetch(post(p+'/details',{...content,csrf:vt,revision:'3'},vc),f.env)).status,409);
 assert.equal((await worker.fetch(post(p+'/state',{csrf:ct,revision:'3',state:'withdrawn'},cc),f.env)).status,303);
 assert.equal((await worker.fetch(get('/staff/media/'+aid,vc),f.env)).status,404);
 }finally{f.sql.close()}
});
test('RC3.27 CRM and finance: scoped customers, assignment, immutable contract amount, installment and receipt limits',async()=>{
 const f=fixture();try{
 const m=await provision(f.db,'commercial_manager','27'), m2=await provision(f.db,'commercial_manager','28'), o=await provision(f.db,'commercial_operator','27'), fin=await provision(f.db,'finance_officer','27'), fin2=await provision(f.db,'finance_officer','28');
 const [mc,mc2,oc,fc,fc2]=await Promise.all([m,m2,o,fin,fin2].map(x=>login(f.env,x)));
 const token=async c=>(await (await worker.fetch(get('/staff',c),f.env)).text()).match(/name="csrf" value="([a-f0-9]{64})"/)[1];
 const [mt,ot,ft,ft2]=await Promise.all([mc,oc,fc,fc2].map(token));
 const send=async(k,a,c,t,d,status=303)=>assert.equal((await worker.fetch(post('/staff/'+k+'/'+a,{csrf:t,...d},c),f.env)).status,status,a);
 const page=async(k,c)=>(await worker.fetch(get('/staff/'+k,c),f.env)).text();
 await send('crm','customer',mc,mt,{name:'RC27_CUSTOMER',contact:'sample@example.invalid',notes:'sample'});
 const customer=f.sql.prepare('SELECT id FROM staging_crm_customers').get().id;
 const contract=crypto.randomUUID();
 f.sql.prepare("INSERT INTO staging_records(id,kind,owner_id,title,description,state,revision) VALUES(?,'contracts',?,'RC27_CONTRACT','sample','ready',1)").run(contract,m.id);
 f.sql.prepare('INSERT INTO staging_record_details(record_id,payload) VALUES(?,?)').run(contract,JSON.stringify({amount:'1000',currency:'IRT'}));
 await send('crm','opportunity',mc,mt,{customer,title:'RC27_OPP',stage:'negotiation',amount:'1200',currency:'IRT',next_date:'2027-01-01',assignee:o.id,contract});
 const op=f.sql.prepare('SELECT id FROM staging_crm_opportunities').get().id;
 assert.match(await page('crm',oc),/RC27_OPP/);assert.doesNotMatch(await page('crm',mc2),/RC27_CUSTOMER/);
 await send('crm','interaction',oc,ot,{id:op,event_date:'2026-12-30',note:'RC27_NOTE'});
 assert.match(await page('crm',mc),/RC27_NOTE/);
 assert.equal((await worker.fetch(get('/staff/crm',fc),f.env)).status,403);
 await send('finance','handoff',mc,mt,{contract,officer:fin.id});
 await send('finance','handoff',mc,mt,{contract,officer:fin.id},409);
 const c=f.sql.prepare('SELECT * FROM staging_finance_cases').get();
 assert.equal(c.amount,1000);assert.match(await page('finance',fc),/RC27_CONTRACT/);assert.doesNotMatch(await page('finance',fc2),/RC27_CONTRACT/);
 await send('finance','installment',fc2,ft2,{id:c.id,label:'X',due_date:'2027-01-01',amount:'1'},409);
 await send('finance','installment',fc,ft,{id:c.id,label:'first',due_date:'2027-01-01',amount:'600'});
 await send('finance','installment',fc,ft,{id:c.id,label:'over',due_date:'2027-01-01',amount:'401'},409);
 const i=f.sql.prepare('SELECT id FROM staging_finance_installments').get().id;
 await send('finance','payment',fc,ft,{id:i,paid_date:'2026-12-30',amount:'200',reference:'RC27_RECEIPT'});
 await send('finance','payment',fc,ft,{id:i,paid_date:'2026-12-30',amount:'200',reference:'RC27_RECEIPT'},409);
 await send('finance','payment',fc,ft,{id:i,paid_date:'2026-12-30',amount:'401',reference:'over'},409);
 assert.match(await page('finance',mc),/RC27_RECEIPT/);
 assert.equal(f.sql.prepare('SELECT SUM(amount) n FROM staging_finance_payments').get().n,200);
 const report=await page('reports',mc);assert.match(report,/گزارش‌های مدیریتی/);assert.match(report,/RC27_CONTRACT/);
 assert.doesNotMatch(await page('reports',mc2),/RC27_CONTRACT|RC27_OPP|RC27_CUSTOMER/);
 const csv=await worker.fetch(get('/staff/reports/finance.csv',fc),f.env);assert.equal(csv.status,200);assert.match(csv.headers.get('Content-Disposition'),/attachment/);assert.match(await csv.text(),/"RC27_CONTRACT","IRT","1000","600","200","800"/);
 assert.equal((await worker.fetch(get('/staff/reports/crm.csv',fc),f.env)).status,403);
 assert.doesNotMatch(await (await worker.fetch(get('/staff/reports/finance.csv',fc2),f.env)).text(),/RC27_CONTRACT/);
 f.sql.prepare("UPDATE staging_crm_opportunities SET title='=2+2',next_date='2020-01-01' WHERE id=?").run(op);
 const oppCsv=await worker.fetch(get('/staff/reports/crm.csv',oc),f.env);assert.match(await oppCsv.text(),/"'=2\+2"/);
 assert.match(await page('reports',mc),/=2\+2/);
 assert.equal((await worker.fetch(get('/staff/reports/finance.csv'),f.env)).status,303);
 assert.equal((await worker.fetch(post('/staff/reports/finance.csv',{},fc),f.env)).status,405);
 await send('finance','reassign_finance',mc,mt,{id:c.id,current:fin.id,officer:fin2.id});
 assert.doesNotMatch(await page('finance',fc),/RC27_CONTRACT/);
 assert.match(await page('finance',fc2),/RC27_RECEIPT/);
 await send('finance','reassign_finance',mc,mt,{id:c.id,current:fin.id,officer:fin2.id},409);
 const details={csrf:mt,revision:'1',party:'QA',number:'QA',start:'',end:'',currency:'IRT',amount:'2000',notes:'',document_url:''};
 assert.equal((await worker.fetch(post('/staff/records/contracts/'+contract+'/details',details,mc),f.env)).status,409);
 assert.equal((await worker.fetch(post('/staff/records/contracts/'+contract+'/details',{...details,amount:'1000'},mc),f.env)).status,303);


 }finally{f.sql.close();}
});
test('RC3.28 normal staff identifiers require explicit isolated pilot flag',async()=>{
 const f=fixture();try{
 const base='/staff/manage',key='a'.repeat(64),env={...f.env,STAFF_STAGING_ADMIN_KEY:key};
 const signed=await worker.fetch(post(base+'/login',{key}),env),cookie=signed.headers.get('Set-Cookie').split(';')[0];
 const csrf=(await (await worker.fetch(get(base,cookie),env)).text()).match(/name="csrf" value="([^"]+)"/)[1];
 const d={csrf,email:'pilot-team@example.org',display_name:'Team pilot',role:'viewer',password:'Pilot-password-test-2026!'};
 assert.equal((await worker.fetch(post(base+'/create-password',d,cookie),env)).status,400);
 const pilot={...env,STAFF_PILOT_REAL_ACCOUNTS:'1'};
 assert.equal((await worker.fetch(post(base+'/create-password',d,cookie),pilot)).status,303);
 assert.match(await (await worker.fetch(get(base,cookie),pilot)).text(),/pilot-team@example.org/);
 const staff=await login(pilot,{email:d.email,key:d.password});
 assert.equal((await worker.fetch(get('/staff/reports',staff),pilot)).status,200);
 assert.equal((await worker.fetch(get('/staff/reports/finance.csv',staff),pilot)).status,403);
 }finally{f.sql.close();}
});
test('RC3.29 archives QA without deleting; published sample records, owner totals and archive account actions excluded',async()=>{
 const f=fixture();try{
 const c=await provision(f.db,'content_manager','archive'),v=await provision(f.db,'viewer','operational');
 const cc=await login(f.env,c),vc=await login(f.env,v);
 const csrf=(await (await worker.fetch(get('/staff',cc),f.env)).text()).match(/name="csrf" value="([^"]+)"/)[1];
 await worker.fetch(post('/staff/records/content/create',{csrf,title:'ARCHIVED_SAMPLE',description:'Private sample content'},cc),f.env);
 const row=f.sql.prepare("SELECT id FROM staging_records WHERE title='ARCHIVED_SAMPLE'").get();
 await worker.fetch(post('/staff/records/content/'+row.id+'/state',{csrf,revision:'1',state:'published'},cc),f.env);
 assert.match(await (await worker.fetch(get('/staff/records/content',vc),f.env)).text(),/ARCHIVED_SAMPLE/);
 f.sql.prepare('INSERT INTO staging_archived_staff(staff_id) VALUES(?)').run(c.id);
 assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM staging_records WHERE id=?').get(row.id).n,1);
 assert.equal((await worker.fetch(get('/staff',cc),f.env)).status,303);
 assert.doesNotMatch(await (await worker.fetch(get('/staff/records/content',vc),f.env)).text(),/ARCHIVED_SAMPLE/);
 assert.doesNotMatch(await (await worker.fetch(get('/staff/reports/records.csv',vc),f.env)).text(),/ARCHIVED_SAMPLE/);
 assert.equal((await worker.fetch(get('/staff/records/content/'+row.id+'/preview',vc),f.env)).status,404);
 const env={...f.env,STAFF_STAGING_ADMIN_KEY:'a'.repeat(64),STAFF_PILOT_REAL_ACCOUNTS:'1'};
 const admin=await worker.fetch(post('/staff/manage/login',{key:env.STAFF_STAGING_ADMIN_KEY}),env);
 const ac=admin.headers.get('Set-Cookie').split(';')[0];
 const page=await (await worker.fetch(get('/staff/manage',ac),env)).text();
 assert.doesNotMatch(page,new RegExp(c.email));assert.match(page,/حساب‌های بایگانی‌شده آزمون: 1/);
 const token=page.match(/name="csrf" value="([^"]+)"/)[1];
 assert.equal((await worker.fetch(post('/staff/manage/disable',{csrf:token,id:c.id,revision:'2'},ac),env)).status,404);
 assert.equal((await worker.fetch(get('/staff/manage/project',ac),env)).status,200);
 }finally{f.sql.close();}
});
