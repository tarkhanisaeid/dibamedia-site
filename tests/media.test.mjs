import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import {identity} from '../src/auth.js';
import {setup} from './d1-fixture.mjs';
import {imageSlots} from '../src/media-slots.js';
import {renderContent} from '../src/render-content.js';
import {MAX_IMAGE} from '../src/media.js';
const host='https://diba.test',key='a7'.repeat(32);
const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVqkAAAAASUVORK5CYII=','base64'));
const setupFlow=async()=>{
 const {db,sql}=setup(),env={CMS_ADMIN_KEY:key,CMS_DB:db,ASSETS:{fetch:async()=>new Response('<html><head></head><body><section class="hero"><div class="hero-inner"><p class="lede">Hero</p></div></section></body></html>',{headers:{'Content-Type':'text/html'}})}};
 const call=(path,options={})=>worker.fetch(new Request(host+path,options),env);
 const post=(path,data,cookie='',origin=host)=>call(path,{method:'POST',headers:{Origin:origin,Cookie:cookie},body:data instanceof FormData?data:new URLSearchParams(data)});
 const login=await post('/admin/login',{key});const cookie=login.headers.get('Set-Cookie').split(';')[0];
 const {csrf}=await identity(new Request(host+'/admin',{headers:{Cookie:cookie}}),env);
 const upload=(mime='image/png',bytes=png,token=csrf,origin=host,session=cookie)=>{const d=new FormData();d.set('csrf',token);d.set('image',new File([bytes],'test.png',{type:mime}));d.set('alt_fa','تصویر <آزمایشی>');d.set('alt_en','Test image');d.set('locale','fa');d.set('section','hero');return post('/admin/media/upload',d,session,origin);};
 return {db,sql,env,call,post,cookie,csrf,upload};
};
test('image upload, assignment, private draft, publication, removal and history restore',async()=>{
 const {sql,call,post,cookie,csrf,upload}=await setupFlow();
 const res=await upload();assert.equal(res.status,303);assert.match(res.headers.get('Location'),/lang=fa&section=hero/);
 const id=sql.prepare('SELECT id FROM media').get().id;const publicPath='/media/'+id,privatePath='/admin/media/file/'+id;
 assert.equal((await call(publicPath)).status,404);
 assert.equal((await call(privatePath)).status,303);
 const privateImg=await call(privatePath,{headers:{Cookie:cookie}});assert.equal(privateImg.status,200);assert.deepEqual(new Uint8Array(await privateImg.arrayBuffer()),png);
 const lib=await call('/admin/media',{headers:{Cookie:cookie}});assert.match(await lib.text(),/تصویر &lt;آزمایشی&gt;/);
 const editor=await call('/admin/content?lang=fa&section=hero',{headers:{Cookie:cookie}});assert.match(await editor.text(),new RegExp(id));
 const save={locale:'fa',section:'hero',revision:'0',csrf,title:'',kicker:'',description:'',note:'',image:id};
 assert.equal((await post('/admin/save',{...save,image:crypto.randomUUID()},cookie)).status,400);
 assert.equal((await post('/admin/save',save,cookie)).status,303);
 assert.equal((await call(publicPath)).status,404);
 assert.equal((await post('/admin/publish',{locale:'fa',section:'hero',revision:'1',csrf},cookie)).status,303);
 let image=await call(publicPath);assert.equal(image.status,200);assert.equal(image.headers.get('Content-Type'),'image/png');assert.deepEqual(new Uint8Array(await image.arrayBuffer()),png);
 assert.equal((await call(publicPath,{method:'HEAD'})).status,200);
 assert.equal((await post('/admin/save',{...save,revision:'2',image:''},cookie)).status,303);
 assert.equal((await post('/admin/publish',{locale:'fa',section:'hero',revision:'3',csrf},cookie)).status,303);
 assert.equal((await call(publicPath)).status,404);
 assert.equal((await post('/admin/restore',{locale:'fa',section:'hero',revision:'4',targetRevision:'2',csrf},cookie)).status,303);
 assert.equal(JSON.parse(sql.prepare('SELECT draft FROM content').get().draft).image,id);
});
test('upload rejects unauthenticated, CSRF, wrong origin, oversized and non-raster data',async()=>{
 const {upload,sql}=await setupFlow();
 assert.equal((await upload('image/png',png,'f'.repeat(64))).status,400);
 assert.equal((await upload('image/png',png,undefined,'https://evil.test')).status,400);
 assert.equal((await upload('image/png',png,undefined,host,'')).status,403);
 assert.equal((await upload('image/svg+xml',png)).status,400);
 assert.equal((await upload('image/png',new Uint8Array(50))).status,400);
 assert.equal((await upload('image/png',new Uint8Array(MAX_IMAGE+1))).status,400);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM media').get().n,0);
});
test('image placement renderer uses scoped card index, escaped alt and private preview URLs',async()=>{
 const {db,sql,upload}=await setupFlow();await upload();
 const id=sql.prepare('SELECT id FROM media').get().id;
 sql.prepare('INSERT INTO content(id,locale,section,draft,published) VALUES(?,?,?,?,?)').run('fa:services','fa','services',JSON.stringify({image_2:id}),JSON.stringify({image_2:id}));
 const hooks=[];
 globalThis.HTMLRewriter=class {on(selector,handler){hooks.push([selector,handler]);return this;}transform(res){return res;}};
 try{
  const response=()=>new Response('<html>',{headers:{'Content-Type':'text/html'}});
  await renderContent(response(),db,'fa');
  const card=hooks.find(([s])=>s==='#services article.svc')[1];let changes=[];
  for(let i=0;i<6;i++)card.element({prepend(html){changes.push([i,html]);}});
  assert.equal(changes.length,1);assert.equal(changes[0][0],1);assert.match(changes[0][1],new RegExp('/media/'+id));assert.match(changes[0][1],/&lt;آزمایشی&gt;/);
  hooks.length=0;await renderContent(response(),db,'fa',{preview:true,rows:[{section:'hero',content:{image:id}}]});
  const hero=hooks.find(([s])=>s==='.hero-visual')[1];let injected='';hero.element({setInnerContent(html){injected=html;}});
  assert.match(injected,new RegExp('/admin/media/file/'+id));assert.ok(hooks.some(([s])=>s==='head'));
 }finally{delete globalThis.HTMLRewriter;}
 assert.equal(Object.values(imageSlots).reduce((a,x)=>a+x.length,0),30);
});
