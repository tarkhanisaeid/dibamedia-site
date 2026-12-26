import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {staffSchema} from '../src/admin-accounts-schema.js';
import {createStaff,disableStaff,activateStaff,rotateStaffKey} from '../src/admin-accounts.js';
import {attemptStaffLogin,staffLoginView,staffWorkspaceLinks} from '../src/admin-staff-login.js';
import {permittedRoute} from '../src/admin-permissions.js';
import {loginStaff,staffIdentity,verifyStaffCsrf,logoutStaff,STAFF_COOKIE} from '../src/admin-staff-auth.js';
const base='https://diba.example';
const actor={email:'dibamedia-admin',role:'admin'};
function setup(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec('PRAGMA foreign_keys=ON;');
 for(const sql of staffSchema)sqlite.exec(sql);
 const db={
  prepare(sql){
   function stmt(args=[]){return {bind:(...next)=>stmt(next),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}),first:async()=>sqlite.prepare(sql).get(...args)??null,all:async()=>({results:sqlite.prepare(sql).all(...args)})};}
   return stmt();
  },
  async batch(statements){
   sqlite.exec('BEGIN');
   try{const results=[];for(const s of statements)results.push(await s.run());sqlite.exec('COMMIT');return results;}
   catch(e){sqlite.exec('ROLLBACK');throw e;}
  }
 };
 return {db,sqlite};
}
const req=(method='GET',cookie='',origin=base,url=base)=>new Request(url+'/admin',{method,headers:{...(cookie?{Cookie:cookie}:{}),...(origin?{Origin:origin}:{})}});
const pair=r=>r.setCookie.split(';')[0];
async function account(db,sqlite){
 const result=await createStaff(db,actor,{email:'staff@example.org',display_name:'Staff',role:'content_manager'});
 return {...result,email:'staff@example.org',activate:()=>activateStaff(db,actor,result.id,1)};
}
test('disabled, invalid and cross-origin credentials never create sessions',async()=>{
 const {db,sqlite}=setup();try{
 const a=await account(db,sqlite);
 assert.equal(await loginStaff(db,req('POST'),a.email,a.key),null);
 assert.equal((await a.activate()).changed,true);
 assert.equal(await loginStaff(db,req('POST'),a.email,'0'.repeat(64)),null);
 assert.equal(await loginStaff(db,req('POST','','https://other.example'),a.email,a.key),null);
 assert.equal(await loginStaff(db,req('GET'),a.email,a.key),null);
 assert.equal(await loginStaff(db,req('POST','','http://diba.example','http://diba.example'),a.email,a.key),null);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM admin_staff_sessions').get().n,0);
 }finally{sqlite.close();}
});
test('active login is isolated, origin-bound, expiring and stores only a digest',async()=>{
 const {db,sqlite}=setup();try{
 const a=await account(db,sqlite);assert.equal((await a.activate()).changed,true);
 const login=await loginStaff(db,req('POST'),a.email.toUpperCase(),a.key);
 assert.match(login.setCookie,/^__Host-diba_staff=[0-9a-f]{64}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=7200$/);
 const c=pair(login);const raw=c.split('=')[1];
 const row=sqlite.prepare('SELECT * FROM admin_staff_sessions').get();
 assert.notEqual(row.token_digest,raw);
 assert.ok(sqlite.prepare('SELECT last_login_at FROM admin_staff').get().last_login_at);
 const ident=await staffIdentity(db,req('GET',c));
 assert.equal(ident.role,'content_manager');assert.equal(ident.email,a.email);
 assert.equal(await staffIdentity(db,req('GET',c,base,'https://other.example')),null);
 assert.equal(await staffIdentity(db,req('GET',c+'; '+c)),null);
 assert.equal(await staffIdentity(db,req('GET','__Host-diba_admin='+raw)),null);
 sqlite.exec("UPDATE admin_staff_sessions SET expires_at=datetime('now','-1 second')");
 assert.equal(await staffIdentity(db,req('GET',c)),null);
 }finally{sqlite.close();}
});
test('CSRF blocks wrong method/origin/token; logout revokes server session',async()=>{
 const {db,sqlite}=setup();try{
 const a=await account(db,sqlite);assert.equal((await a.activate()).changed,true);
 const c=pair(await loginStaff(db,req('POST'),a.email,a.key));
 const {csrf}=await staffIdentity(db,req('GET',c));
 assert.equal(await verifyStaffCsrf(req('GET',c),csrf),false);
 assert.equal(await verifyStaffCsrf(req('POST',c,'https://other.example'),csrf),false);
 assert.equal(await verifyStaffCsrf(req('POST',c),'0'.repeat(64)),false);
 assert.equal(await logoutStaff(db,req('POST',c),'0'.repeat(64)),null);
 assert.ok(await staffIdentity(db,req('GET',c)));
 assert.equal(await verifyStaffCsrf(req('POST',c),csrf),true);
 assert.match((await logoutStaff(db,req('POST',c),csrf)).setCookie,/Max-Age=0$/);
 assert.equal(await staffIdentity(db,req('GET',c)),null);
 }finally{sqlite.close();}
});
test('disabling an account invalidates all existing sessions',async()=>{
 const {db,sqlite}=setup();try{
 const a=await account(db,sqlite);assert.equal((await a.activate()).changed,true);
 const c1=pair(await loginStaff(db,req('POST'),a.email,a.key));
 const c2=pair(await loginStaff(db,req('POST'),a.email,a.key));
 assert.notEqual(c1,c2);
 assert.equal((await disableStaff(db,actor,a.id,2)).changed,true);
 assert.equal(await staffIdentity(db,req('GET',c1)),null);
 assert.equal(await staffIdentity(db,req('GET',c2)),null);
 assert.equal(await loginStaff(db,req('POST'),a.email,a.key),null);
 }finally{sqlite.close();}
});

test('lifecycle mutations reject staff actors, stale revisions and missing accounts',async()=>{
 const {db,sqlite}=setup();try{
 const a=await account(db,sqlite);
 for(const action of [activateStaff,disableStaff,rotateStaffKey]){
  await assert.rejects(()=>action(db,{role:'content_manager',email:a.email},a.id,1),/Forbidden/);
  await assert.rejects(()=>action(db,{role:'admin',email:a.email},a.id,1),/Forbidden/);
  assert.equal((await action(db,actor,crypto.randomUUID(),1)).changed,false);
  await assert.rejects(()=>action(db,actor,a.id,-1),TypeError);
 }
 assert.equal((await activateStaff(db,actor,a.id,1)).changed,true);
 assert.equal((await disableStaff(db,actor,a.id,1)).changed,false);
 assert.equal((await rotateStaffKey(db,actor,a.id,1)).changed,false);
 assert.equal(sqlite.prepare('SELECT revision FROM admin_staff').get().revision,2);
 assert.deepEqual(sqlite.prepare('SELECT action FROM admin_staff_audit ORDER BY rowid').all().map(x=>x.action),['create_disabled','activate']);
 }finally{sqlite.close();}
});
test('rotation preserves account state, invalidates old key and all sessions, records one audit',async()=>{
 const {db,sqlite}=setup();try{
 const a=await account(db,sqlite);await a.activate();
 const c=pair(await loginStaff(db,req('POST'),a.email,a.key));
 const c2=pair(await loginStaff(db,req('POST'),a.email,a.key));
 const r=await rotateStaffKey(db,actor,a.id,2);
 assert.equal(r.changed,true);assert.match(r.key,/^[a-f0-9]{64}$/);assert.notEqual(r.key,a.key);
 assert.equal((await rotateStaffKey(db,actor,a.id,2)).changed,false);
 assert.equal(await staffIdentity(db,req('GET',c)),null);
 assert.equal(await staffIdentity(db,req('GET',c2)),null);
 assert.equal(await loginStaff(db,req('POST'),a.email,a.key),null);
 assert.ok(await loginStaff(db,req('POST'),a.email,r.key));
 const row=sqlite.prepare('SELECT * FROM admin_staff').get();
 assert.equal(row.status,'active');assert.notEqual(row.credential_digest,r.key);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM admin_staff_audit WHERE action='rotate_key'").get().n,1);
 assert.equal((await disableStaff(db,actor,a.id,3)).changed,true);
 const disabled=await rotateStaffKey(db,actor,a.id,4);
 assert.equal(disabled.changed,true);
 assert.equal(await loginStaff(db,req('POST'),a.email,disabled.key),null);
 assert.equal((await activateStaff(db,actor,a.id,5)).changed,true);
 assert.ok(await loginStaff(db,req('POST'),a.email,disabled.key));
 }finally{sqlite.close();}
});
const loginRequest=(ip='203.0.113.4',origin=base)=>new Request(base+'/staff/login',{method:'POST',headers:{Origin:origin,'CF-Connecting-IP':ip,'X-Forwarded-For':'192.0.2.99'}});
test('rate limiting reserves only ten attempts per IP across concurrent requests',async()=>{
 const {db,sqlite}=setup();try{
 const a=await account(db,sqlite);await a.activate();
 const secret='a'.repeat(64);
 const outcomes=await Promise.all(Array.from({length:12},()=>attemptStaffLogin(db,loginRequest(),secret,a.email,'0'.repeat(64))));
 assert.equal(outcomes.filter(x=>x.status===403).length,10);
 assert.equal(outcomes.filter(x=>x.status===429).length,2);
 assert.ok(outcomes.filter(x=>x.status===429).every(x=>x.retryAfter>=1&&x.retryAfter<=300));
 assert.equal((await attemptStaffLogin(db,loginRequest(),secret,a.email,a.key)).status,429);
 const good=await attemptStaffLogin(db,loginRequest('203.0.113.5'),secret,a.email,a.key);
 assert.equal(good.status,303);
 const row=sqlite.prepare('SELECT * FROM admin_staff_login_limits ORDER BY attempts DESC').get();
 assert.equal(row.attempts,10);assert.match(row.bucket_key,/^[0-9a-f]{64}$/);
 assert.ok(!JSON.stringify(row).includes('203.0.113.4'));
 }finally{sqlite.close();}
});
test('rate limiter rejects untrusted inputs and fails closed without schema or secret',async()=>{
 const {db,sqlite}=setup();try{
 const secret='b'.repeat(64);
 assert.equal((await attemptStaffLogin(db,loginRequest(''),secret,'','')).status,503);
 assert.equal((await attemptStaffLogin(db,loginRequest(),'invalid','','')).status,503);
 assert.equal((await attemptStaffLogin(db,loginRequest('203.0.113.4','https://evil.example'),secret,'','')).status,403);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM admin_staff_login_limits').get().n,0);
 sqlite.prepare('INSERT INTO admin_staff_login_limits VALUES(?,?,?)').run('old',1,1);
 assert.equal((await attemptStaffLogin(db,loginRequest(),secret,'','')).status,403);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM admin_staff_login_limits WHERE bucket_key='old'").get().n,0);
 sqlite.exec('DROP TABLE admin_staff_login_limits');
 assert.equal((await attemptStaffLogin(db,loginRequest(),secret,'','')).status,503);
 }finally{sqlite.close();}
});
test('staff workspace exposes only allowed GET routes; finance and viewer remain closed',()=>{
 assert.match(staffLoginView(),/type="password"/);
 for(const role of ['commercial_manager','commercial_operator','content_manager','finance_officer','viewer']){
  const user={role,email:'staff@example.org'};
  for(const item of staffWorkspaceLinks(user))assert.equal(permittedRoute(user,item.path,'GET'),true);
  assert.equal(permittedRoute(user,'/admin/users','GET'),false);
  assert.equal(permittedRoute(user,'/admin/users/activate','POST'),false);
 }
 assert.deepEqual(staffWorkspaceLinks({role:'finance_officer'}),[]);
 assert.deepEqual(staffWorkspaceLinks({role:'viewer'}),[]);
 assert.deepEqual(staffWorkspaceLinks(actor),[]);
});
