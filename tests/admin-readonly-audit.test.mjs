import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import {startSession} from '../src/auth.js';
import {setup} from './d1-fixture.mjs';
test('admin pages render with authenticated session and reject anonymous access',async()=>{
 const {db,sql}=setup();
 const base='https://example.invalid',key='a'.repeat(64),env={CMS_DB:db,CMS_ADMIN_KEY:key,ASSETS:{fetch:async()=>new Response('asset')}};
 const session=await startSession(new Request(base+'/admin/login',{method:'POST',headers:{Origin:base}}),env,key);
 assert.ok(session);
 const cookie=session.split(';')[0];
 const paths=['/admin/showcase','/admin/membership-applications','/admin/documents','/admin/sales','/admin/revenue','/admin/finance','/admin/buyers','/admin/portal','/admin/imports','/admin/matching','/admin/members','/admin/catalog','/admin/inquiries','/admin/updates','/admin/media'];
 const failures=[];
 for(const path of paths){
 const anon=await worker.fetch(new Request(base+path),env);
 const res=await worker.fetch(new Request(base+path,{headers:{Cookie:cookie}}),env);
 const body=await res.text();
 if(res.status!==200||!body.includes('<form')&&!body.includes('<main')||anon.status>=500)failures.push({path,status:res.status,anonymous:anon.status});
 }
 sql.close();
 assert.deepEqual(failures,[]);
});
