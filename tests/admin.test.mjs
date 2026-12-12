import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import {identity,startSession} from '../src/auth.js';
import {publishedContent} from '../src/content.js';
import {setup} from './d1-fixture.mjs';

const host='https://example.test';
const key='a7'.repeat(32); // test-only fixture; never used in deployment
const env0={ASSETS:{fetch:async()=>new Response('public')}};
const call=(env,path,options={})=>worker.fetch(new Request(host+path,options),env);
const post=(env,path,body,cookie='',origin=host)=>call(env,path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded',Cookie:cookie},body:new URLSearchParams(body)});
const signIn=async env=>{
 const res=await post(env,'/admin/login',{key});
 assert.equal(res.status,303);
 const raw=res.headers.get('Set-Cookie');
 assert.match(raw,/Secure; HttpOnly; SameSite=Strict/);
 const cookie=raw.split(';')[0];
 const user=await identity(new Request(host+'/admin',{headers:{Cookie:cookie}}),env);
 assert.equal(user.role,'admin');
 return {cookie,csrf:user.csrf};
};
test('public routes remain available without admin configuration',async()=>{
 for(const path of ['/','/en/']) assert.equal(await (await call(env0,path)).text(),'public');
});
test('admin fails closed without a configured secret',async()=>{
 for(const path of ['/admin','/admin/login','/admin/content?lang=en','/admin/history?lang=fa&section=hero']){
  const res=await call(env0,path);assert.equal(res.status,503);assert.equal(res.headers.get('Cache-Control'),'no-store');
 }
});
test('anonymous reads redirect and mutations fail without a session',async()=>{
 const env={...env0,CMS_ADMIN_KEY:key};
 assert.equal((await call(env,'/admin/content')).headers.get('Location'),'/admin/login');
 assert.equal((await post(env,'/admin/save',{})).status,403);
 assert.equal((await call(env,'/admin',{headers:{Cookie:'__Host-diba_admin=malformed'}})).status,303);
});
test('admin form pages preserve real same-origin POST Origin headers',async()=>{
 const {db}=setup();
 const env={...env0,CMS_ADMIN_KEY:key,CMS_DB:db};
 const login=await call(env,'/admin/login');
 assert.equal(login.headers.get('Referrer-Policy'),'same-origin');
 assert.match(await login.text(),/<form method="post" action="\/admin\/login"/);
 const {cookie}=await signIn(env);
 for(const path of ['/admin','/admin/content?lang=fa','/admin/content?lang=en']){
  const page=await call(env,path,{headers:{Cookie:cookie}});
  assert.equal(page.status,200);
  assert.equal(page.headers.get('Referrer-Policy'),'same-origin');
 }
 assert.equal((await post(env,'/admin/login',{key},'','null')).status,400);
});
test('login rejects invalid key, cross-origin forms and duplicate fields',async()=>{
 const env={...env0,CMS_ADMIN_KEY:key};
 assert.equal((await post(env,'/admin/login',{key:'b8'.repeat(32)})).status,403);
 assert.equal((await post(env,'/admin/login',{key},'','https://other.test')).status,400);
 const res=await call(env,'/admin/login',{method:'POST',headers:{Origin:host,'Content-Type':'application/x-www-form-urlencoded'},body:'key='+key+'&key='+key});
 assert.equal(res.status,400);
 assert.equal((await post(env,'/admin/login',{key:'X'.repeat(1200)})).status,400);
});
test('session rejects tampering, expiration, cross-host replay and key rotation',async()=>{
 const env={...env0,CMS_ADMIN_KEY:key};
 const request=new Request(host+'/admin/login',{method:'POST',headers:{Origin:host}});
 const raw=await startSession(request,env,key,1000);
 const cookie=raw.split(';')[0];
 const signed=new Request(host+'/admin',{headers:{Cookie:cookie}});
 assert.ok(await identity(signed,env,1001));
 assert.equal(await identity(signed,env,8200),null);
 assert.equal(await identity(signed,{...env,CMS_ADMIN_KEY:'b8'.repeat(32)},1001),null);
 assert.equal(await identity(new Request('https://wrong.test/admin',{headers:{Cookie:cookie}}),env,1001),null);
 assert.equal(await identity(new Request(host+'/admin',{headers:{Cookie:cookie.slice(0,-1)+(cookie.endsWith('a')?'b':'a')}}),env,1001),null);
});
test('authenticated dashboard, save, publish, history, restore and logout work through HTTP handlers',async()=>{
 const {db,sql}=setup();
 const env={...env0,CMS_ADMIN_KEY:key,CMS_DB:db};
 const {cookie,csrf}=await signIn(env);
 const opts={headers:{Cookie:cookie}};
 const dash=await call(env,'/admin',opts);assert.equal(dash.status,200);
 assert.match(await dash.text(),/پنل مدیریت/);
 const edit=await call(env,'/admin/content?lang=fa',opts);assert.equal(edit.status,200);
 assert.match(await edit.text(),/ذخیره پیش‌نویس/);
 const payload={locale:'fa',section:'hero',revision:'0',csrf,title:'عنوان آزمایشی',kicker:'',description:'توضیح',note:''};
 assert.equal((await post(env,'/admin/save',{...payload,csrf:'f'.repeat(64)},cookie)).status,403);
 assert.equal((await post(env,'/admin/save',payload,cookie,'https://evil.test')).status,400);
 assert.equal((await post(env,'/admin/save',payload,cookie)).status,303);
 assert.equal((await post(env,'/admin/save',payload,cookie)).status,409);
 assert.deepEqual(await publishedContent(db,'fa'),[]);
 assert.equal((await post(env,'/admin/publish',{...payload,revision:'1'},cookie)).status,303);
 assert.equal((await publishedContent(db,'fa'))[0].content.title,'عنوان آزمایشی');
 assert.equal((await post(env,'/admin/save',{...payload,revision:'2',title:'نسخه جدید'},cookie)).status,303);
 const history=await call(env,'/admin/history?lang=fa&section=hero',opts);
 assert.equal(history.status,200);assert.match(await history.text(),/بازگرداندن این نسخه به پیش‌نویس/);
 assert.equal((await post(env,'/admin/restore',{...payload,revision:'3',targetRevision:'2'},cookie)).status,303);
 assert.equal(JSON.parse(sql.prepare("SELECT draft FROM content WHERE section='hero' AND locale='fa'").get().draft).title,'عنوان آزمایشی');
 assert.equal((await publishedContent(db,'fa'))[0].content.title,'عنوان آزمایشی');
 const logout=await post(env,'/admin/logout',{csrf},cookie);assert.equal(logout.status,303);assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0/);
 assert.equal((await call(env,'/admin')).status,303);
});
