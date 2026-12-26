import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {staffSchema} from '../src/admin-accounts-schema.js';
import {createStaff,disableStaff} from '../src/admin-accounts.js';
import {loginStaff,staffIdentity,verifyStaffCsrf,logoutStaff,STAFF_COOKIE} from '../src/admin-staff-auth.js';
const base='https://diba.example';
const actor={email:'dibamedia-admin',role:'admin'};
function setup(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec('PRAGMA foreign_keys=ON;');
 for(const sql of staffSchema)sqlite.exec(sql);
 const db={
  prepare(sql){
   function stmt(args=[]){return {bind:(...next)=>stmt(next),run:async()=>({meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}),first:async()=>sqlite.prepare(sql).get(...args)??null};}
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
 return {...result,email:'staff@example.org',activate:()=>sqlite.prepare("UPDATE admin_staff SET status='active' WHERE id=?").run(result.id)};
}
test('disabled, invalid and cross-origin credentials never create sessions',async()=>{
 const {db,sqlite}=setup();try{
 const a=await account(db,sqlite);
 assert.equal(await loginStaff(db,req('POST'),a.email,a.key),null);
 a.activate();
 assert.equal(await loginStaff(db,req('POST'),a.email,'0'.repeat(64)),null);
 assert.equal(await loginStaff(db,req('POST','','https://other.example'),a.email,a.key),null);
 assert.equal(await loginStaff(db,req('GET'),a.email,a.key),null);
 assert.equal(await loginStaff(db,req('POST','','http://diba.example','http://diba.example'),a.email,a.key),null);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM admin_staff_sessions').get().n,0);
 }finally{sqlite.close();}
});
test('active login is isolated, origin-bound, expiring and stores only a digest',async()=>{
 const {db,sqlite}=setup();try{
 const a=await account(db,sqlite);a.activate();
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
 const a=await account(db,sqlite);a.activate();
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
 const a=await account(db,sqlite);a.activate();
 const c1=pair(await loginStaff(db,req('POST'),a.email,a.key));
 const c2=pair(await loginStaff(db,req('POST'),a.email,a.key));
 assert.notEqual(c1,c2);
 await disableStaff(db,actor,a.id);
 assert.equal(await staffIdentity(db,req('GET',c1)),null);
 assert.equal(await staffIdentity(db,req('GET',c2)),null);
 assert.equal(await loginStaff(db,req('POST'),a.email,a.key),null);
 }finally{sqlite.close();}
});
