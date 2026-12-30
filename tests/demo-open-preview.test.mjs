import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../demo/rc324-open-preview.mjs';
const origin='https://demo.example';
test('RC3.24 all direct showcase routes are public GET and HEAD only',async()=>{
 const paths=['/','/demo','/users','/users/','/tasks','/catalog','/news','/finance','/members','/contracts','/media','/strategy','/opportunities','/reports','/documents/','/progress/'];
 for(const path of paths){
  const r=await worker.fetch(new Request(origin+path+'?utm_source=chatgpt.com'));
  assert.equal(r.status,200,path);
  assert.match(r.headers.get('Content-Security-Policy'),/connect-src 'none'/);
  assert.equal(r.headers.get('Set-Cookie'),null);
  const html=await r.text();
  assert.match(html,/<title>/);
  const head=await worker.fetch(new Request(origin+path,{method:'HEAD'}));
  assert.equal(head.status,200);assert.equal(await head.text(),'');
  assert.equal((await worker.fetch(new Request(origin+path,{method:'POST'}))).status,405);
 }
 assert.equal((await worker.fetch(new Request(origin+'/unknown'))).status,404);
});
test('showcase script parses and exposes direct route and local-only role/user demo',async()=>{
 const html=await (await worker.fetch(new Request(origin+'/users'))).text();
 const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 assert.doesNotThrow(()=>new Function(js));
 assert.match(js,/people:'\/users'/);assert.match(js,/tasks:'\/tasks'/);
 assert.match(js,/newperson/);assert.match(js,/personrole/);assert.match(js,/personreset/);
 assert.match(js,/sessionStorage/);assert.doesNotMatch(js,/\bfetch\s*\(/);
});
