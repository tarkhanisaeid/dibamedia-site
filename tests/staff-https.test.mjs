import test from 'node:test';
import assert from 'node:assert/strict';
import {request as httpsRequest} from 'node:https';
import {checkServerIdentity} from 'node:tls';
import {startLocalPreview} from '../preview/staff-local.mjs';
function send(local,path,{method='GET',cookie,body,origin=local.origin,headers={}}={}){
 return new Promise((resolve,reject)=>{
  const encoded=body===undefined?undefined:new URLSearchParams(body).toString();
  const r=httpsRequest(local.origin+path,{method,ca:local.cert,checkServerIdentity:(_,cert)=>checkServerIdentity('127.0.0.1',cert),headers:{...(cookie?{Cookie:cookie}:{}),...(method==='POST'?{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'}:{}),...(encoded!==undefined?{'Content-Length':Buffer.byteLength(encoded)}:{}),...headers}},res=>{
   const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,html:Buffer.concat(chunks).toString('utf8')}));
  });
  r.on('error',reject);r.end(encoded);
 });
}
const csrf=html=>html.match(/name="csrf" value="([a-f0-9]{64})"/)?.[1];
test('real HTTPS transport: all roles, cookie security, work flow, reassignment, approval and logout',async()=>{
 const local=await startLocalPreview();
 try{
  const sessions={};
  for(const [name,a] of Object.entries(local.accounts)){
   const start=await send(local,'/staff/login');assert.equal(start.status,200);
   assert.match(start.headers['cache-control'],/no-store/);
   const logged=await send(local,'/staff/login',{method:'POST',body:{email:a.email,key:a.key}});
   assert.equal(logged.status,303);
   const set=logged.headers['set-cookie'][0];
   assert.match(set,/^__Host-diba_staff=[0-9a-f]{64}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=7200$/);
   const cookie=set.split(';')[0],dash=await send(local,'/staff',{cookie});
   assert.equal(dash.status,200);assert.ok(csrf(dash.html));
   assert.doesNotMatch(dash.html,/FAKE_PRIVATE|FAKE_DRAFT|999999|123456/);
   assert.match(dash.headers['content-security-policy'],/frame-ancestors 'none'/);
   sessions[name]={cookie,csrf:csrf(dash.html)};
  }
  const m=sessions.manager,o=sessions.operator,o2=sessions.operator2,m2=sessions.manager2;
  for(const name of ['content','finance','viewer'])assert.equal((await send(local,'/staff/work',sessions[name])).status,403);
  const created=await send(local,'/staff/work/create',{method:'POST',cookie:m.cookie,body:{csrf:m.csrf,kind:'case',title:'پرونده آزمون HTTPS',summary:'شرح ساختگی',assignee:local.accounts.operator.id}});
  assert.equal(created.status,303);
  const path=created.headers.location;
  assert.equal((await send(local,path,m2)).status,404);
  assert.equal((await send(local,path,o2)).status,404);
  assert.match((await send(local,path,o)).html,/شرح ساختگی/);
  const transition=(u,action,revision)=>send(local,path+'/transition',{method:'POST',cookie:u.cookie,body:{csrf:u.csrf,action,revision:String(revision)}});
  assert.equal((await transition(o,'start',1)).status,303);
  const reassigned=await send(local,path+'/assign',{method:'POST',cookie:m.cookie,body:{csrf:m.csrf,assignee:local.accounts.operator2.id,revision:'2'}});
  assert.equal(reassigned.status,303);
  assert.equal((await send(local,path,o)).status,404);
  assert.equal((await transition(o,'submit',3)).status,409);
  assert.equal((await transition(o2,'start',3)).status,303);
  assert.equal((await transition(o2,'submit',4)).status,303);
  assert.equal((await transition(m,'return',5)).status,303);
  assert.equal((await transition(o2,'start',6)).status,303);
  assert.equal((await transition(o2,'submit',7)).status,303);
  assert.equal((await transition(m,'approve',8)).status,303);
  assert.match((await send(local,path,m)).html,/تأییدشده/);
  assert.equal(local.sqlite.prepare('SELECT COUNT(*) n FROM staff_work_events').get().n,9);
  assert.equal((await send(local,'/staff/logout',{method:'POST',cookie:m.cookie,origin:'https://evil.invalid',body:{csrf:m.csrf}})).status,403);
  assert.equal((await send(local,'/staff/logout',{method:'POST',cookie:m.cookie,body:{csrf:'0'.repeat(64)}})).status,403);
  const out=await send(local,'/staff/logout',{method:'POST',cookie:m.cookie,body:{csrf:m.csrf}});
  assert.equal(out.status,303);assert.match(out.headers['set-cookie'][0],/Max-Age=0/);
  assert.equal((await send(local,'/staff',m)).headers.location,'/staff/login');
  assert.equal((await send(local,'/admin',m)).status,404);
 }finally{await local.close();}
});
test('HTTPS: loopback peer overrides spoofed CF header, limiter cannot be bypassed by rotating fake IPs',async()=>{
 const local=await startLocalPreview();
 try{
  const a=local.accounts.manager;
  for(let i=0;i<10;i++){
   const r=await send(local,'/staff/login',{method:'POST',headers:{'CF-Connecting-IP':'203.0.113.'+(i+1)},body:{email:a.email,key:'0'.repeat(64)}});
   assert.equal(r.status,403);
  }
  const locked=await send(local,'/staff/login',{method:'POST',headers:{'CF-Connecting-IP':'198.51.100.1'},body:{email:a.email,key:a.key}});
  assert.equal(locked.status,429);assert.ok(Number(locked.headers['retry-after'])>0);
  assert.equal(locked.headers['set-cookie'],undefined);
  const badHost=await send(local,'/staff/login',{headers:{Host:'not-local.invalid'}});
  assert.equal(badHost.status,400);
 }finally{await local.close();}
});
