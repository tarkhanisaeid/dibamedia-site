import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
const env = {ASSETS:{fetch:async()=>new Response('public')}};
test('public routes remain available',async()=>{
 for(const path of ['/','/en/']) assert.equal(await (await worker.fetch(new Request('https://example.test'+path),env)).text(),'public');
});
test('admin fails closed without configuration',async()=>{
 for(const path of ['/admin','/admin/','/admin/private','/admin/history?lang=fa&section=hero','/admin/content?lang=en']){
 const res=await worker.fetch(new Request('https://example.test'+path),env);
 assert.equal(res.status,403);
 assert.equal(res.headers.get('Cache-Control'),'no-store');
 }
});
test('unsigned identity header is rejected',async()=>{
 const res=await worker.fetch(new Request('https://example.test/admin',{headers:{'Cf-Access-Authenticated-User-Email':'admin@example.test'}}),{...env,ACCESS_ISSUER:'https://example.cloudflareaccess.com',ACCESS_AUD:'test'});
 assert.equal(res.status,403);
});
test('malformed token is rejected',async()=>{
 const res=await worker.fetch(new Request('https://example.test/admin',{headers:{'Cf-Access-Jwt-Assertion':'bad.bad.bad'}}),{...env,ACCESS_ISSUER:'https://example.cloudflareaccess.com',ACCESS_AUD:'test'});
 assert.equal(res.status,403);
});
