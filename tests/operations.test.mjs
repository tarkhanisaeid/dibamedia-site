import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import {identity} from '../src/auth.js';
import {setup} from './d1-fixture.mjs';
import {publicPage} from '../src/public-site.js';
const origin='https://diba.test',key='bd'.repeat(32);
const payload={locale:'fa',name:'کاربر آزمون',organization:'استودیو آزمون',email:'test@example.test',phone:'',asset:'animation',market:'domestic',service:'sales',rights:'owner',description:'یک پرونده واقعی‌نما برای آزمون محلی و نه سایت اصلی',consent:'yes',website:''};
const flow=async()=>{
 const {db,sql}=setup(),env={CMS_DB:db,CMS_ADMIN_KEY:key,ASSETS:{fetch:async()=>new Response('static')}};
 const get=(path,cookie='')=>worker.fetch(new Request(origin+path,{headers:{Cookie:cookie}}),env);
 const post=(path,body,cookie='',source=origin,ip='192.0.2.4')=>worker.fetch(new Request(origin+path,{method:'POST',headers:{Origin:source,Cookie:cookie,'CF-Connecting-IP':ip},body:new URLSearchParams(body)}),env);
 const res=await post('/admin/login',{key});const cookie=res.headers.get('Set-Cookie').split(';')[0];
 const {csrf}=await identity(new Request(origin+'/admin',{headers:{Cookie:cookie}}),env);
 return {db,sql,env,get,post,cookie,csrf};
};
test('public Iranian and English pages describe domestic plus international business and working application form',async()=>{
 const {db}=await flow();
 for(const locale of ['fa','en']){
  const res=await publicPage(db,locale),html=await res.text();
  assert.equal(res.status,200);const root=locale==='fa'?'/':'/en/';assert.ok(html.includes(root+'catalog/'));assert.ok(html.includes(root+'opportunities/'));
  assert.match(html,/commercial|تجاری‌سازی/i);assert.doesNotMatch(html,/class="join-card"/);const application=await (await publicPage(db,locale,{page:"opportunities"})).text();assert.match(application,/action="\/apply\?lang=/);assert.match(application,/name="consent"/);
  assert.ok(html.includes(root+"activity/"));assert.match(await (await publicPage(db,locale,{page:"services"})).text(),/id="how"/);assert.doesNotMatch(html,/test@example\.test/);
 }
});
test('real inquiry receipt, private pipeline, status update, stale revision guard, real analytics',async()=>{
 const {sql,get,post,cookie,csrf}=await flow();
 assert.equal((await post('/apply?lang=fa',payload,'','https://evil.test')).status,400);
 assert.equal((await post('/apply?lang=fa',{...payload,consent:''})).status,400);
 assert.equal((await post('/apply?lang=fa',{...payload,website:'spam'})).status,400);
 assert.equal((await post('/apply?lang=fa',{...payload,email:'invalid'})).status,400);
 const receipt=await post('/apply?lang=fa',payload);assert.equal(receipt.status,201);
 const r=sql.prepare('SELECT * FROM inquiries').get();assert.equal(r.market,'domestic');assert.equal(r.status,'new');
 assert.match(await receipt.text(),new RegExp(r.id));
 assert.equal((await get('/admin/inquiries')).status,303);
 assert.equal((await post('/admin/inquiries/update',{id:r.id,status:'review',revision:'0',notes:'x',csrf},'')).status,403);
 const list=await get('/admin/inquiries',cookie);assert.match(await list.text(),/استودیو آزمون/);
 assert.equal((await post('/admin/inquiries/update',{id:r.id,status:'review',revision:'0',notes:'تماس اولیه',csrf:'f'.repeat(64)},cookie)).status,403);
 assert.equal((await post('/admin/inquiries/update',{id:r.id,status:'review',revision:'0',notes:'تماس اولیه',csrf},cookie)).status,303);
 assert.equal((await post('/admin/inquiries/update',{id:r.id,status:'closed',revision:'0',notes:'x',csrf},cookie)).status,409);
 assert.equal(sql.prepare('SELECT status FROM inquiries').get().status,'review');
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM inquiry_events').get().n,2);
 const dash=await get('/admin',cookie);assert.match(await dash.text(),/نمودار مراحل پرونده‌ها/);
 const detail=await get('/admin/inquiries?id='+r.id,cookie);assert.match(await detail.text(),/تماس اولیه/);
 assert.doesNotMatch(await (await get('/')).text(),/test@example\.test/);
});
test('daily intake throttling stores no raw IP and does not record rejected submissions',async()=>{
 const {post,sql}=await flow();
 for(let i=0;i<5;i++)assert.equal((await post('/apply',payload)).status,201);
 assert.equal((await post('/apply',payload)).status,429);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM inquiries').get().n,5);
 const row=sql.prepare('SELECT * FROM inquiry_rate').get();assert.equal(row.count,5);assert.match(row.fingerprint,/^[a-f0-9]{64}$/);assert.notEqual(row.fingerprint,'192.0.2.4');
});
test('bilingual updates stay private until publication, escape text, and can be withdrawn',async()=>{
 const {post,get,cookie,csrf,sql}=await flow();
 const update={id:'',revision:'0',csrf,title_fa:'راه‌اندازی جدید <script>',body_fa:'جزئیات اطلاعیه',title_en:'New update',body_en:'A real announcement'};
 assert.equal((await post('/admin/updates/save',update,cookie)).status,303);
 const id=sql.prepare('SELECT id FROM site_updates').get().id;
 assert.doesNotMatch(await (await get('/')).text(),/راه‌اندازی جدید/);
 assert.equal((await post('/admin/updates/publish',{id,revision:'0',csrf},cookie)).status,303);
 assert.match(await (await get('/')).text(),/راه‌اندازی جدید &lt;script&gt;/);
 assert.match(await (await get('/en/')).text(),/New update/);
 assert.equal((await post('/admin/updates/unpublish',{id,revision:'1',csrf},cookie)).status,303);
 assert.doesNotMatch(await (await get('/')).text(),/راه‌اندازی جدید/);
});
test('card copy can be changed independently without old form compatibility regression',async()=>{
 const {post,get,cookie,csrf,sql}=await flow();
 const e=await get('/admin/content?lang=fa&section=services',cookie);assert.match(await e.text(),/name="card_1_title"/);
 assert.equal((await post('/admin/save',{locale:'fa',section:'services',revision:'0',csrf,title:'',description:'',card_1_title:'خدمت جدید',card_1_body:'شرح جدید'},cookie)).status,303);
 assert.equal(JSON.parse(sql.prepare('SELECT draft FROM content').get().draft).card_1_title,'خدمت جدید');
});
test('all nine application pathways work in both languages, with research directed to public updates', async()=>{
 const {get,post,sql,cookie}=await flow();
 const roles=['owner','project','investor','manufacturer','buyer','brand','partner','institution','expert'];
 for(const locale of ['fa','en']){
  const root=locale==='fa'?'/':'/en/';
  const home=await (await get(root+'opportunities/')).text();
  for(const role of roles){
   assert.ok(home.includes(root+'visitors/'+role+'/'));
   const html=await (await get(root+'?visitor='+role)).text();
   assert.match(html,new RegExp('name="visitor" value="'+role+'"'));
   const join=html.slice(html.indexOf('class="join-grid"'));
   assert.equal((join.match(/class="join-card"/g)||[]).length,1);
   assert.match(join,/name="detail0"[^>]*required/);
   assert.match(join,/name="detail1"[^>]*required/);
   assert.ok(html.includes((locale==='fa'?'/en/':'/')+'?visitor='+role+'#join'));
  }
  assert.ok(home.includes(root+"visitors/research/"));
 }
 const redirect=await get('/en?visitor=investor');assert.equal(redirect.status,301);
 assert.equal(redirect.headers.get('Location'),origin+'/en/?visitor=investor');
 for(const [i,visitor] of roles.entries()){
  const response=await post('/apply?lang=fa',{...payload,visitor,detail0:'جزئیات اول',detail1:'جزئیات دوم'},'',origin,'192.0.2.'+(10+i));
  assert.equal(response.status,201);
  const filtered=await (await get('/admin/inquiries?visitor='+visitor,cookie)).text();
  assert.match(filtered,/کاربر آزمون/);
 }
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM inquiries').get().n,9);
 assert.equal((await post('/apply',{...payload,visitor:'investor',detail0:'x'})).status,400);
 assert.equal((await post('/apply',{...payload,visitor:'__proto__',detail0:'x',detail1:'y'})).status,400);
 assert.equal((await post('/apply',{...payload,name:'GENERAL_TEST',visitor:'general',description:'[نوع مراجعه‌کننده: سرمایه‌گذار]\\nمتن آزمایشی'})).status,201);
 const investor=await (await get('/admin/inquiries?visitor=investor',cookie)).text();
 assert.doesNotMatch(investor,/GENERAL_TEST/);
 const general=await (await get('/admin/inquiries?visitor=general',cookie)).text();
 assert.match(general,/GENERAL_TEST/);
});
test('long Persian applications and private notes fit form byte limits; assigned work survives legacy edits',async()=>{
 const {post,get,sql,cookie,csrf}=await flow();
 const response=await post('/apply',{...payload,visitor:'owner',detail0:'آ'.repeat(300),detail1:'آ'.repeat(300),description:'آ'.repeat(3500)});
 assert.equal(response.status,201);
 const id=sql.prepare('SELECT id FROM inquiries').get().id;
 const update={id,status:'review',notes:'ی'.repeat(6000),revision:'0',csrf,work_owner:'مسئول آزمون',work_priority:'urgent',work_due:'2020-01-01',work_next:'تماس آزمایشی'};
 assert.equal((await post('/admin/inquiries/update',update,cookie)).status,303);
 assert.equal((await post('/admin/inquiries/update',{...update,revision:'1',work_due:'2026-02-30'},cookie)).status,400);
 assert.equal((await post('/admin/inquiries/update',{id,status:'qualified',notes:'یادداشت تازه',revision:'1',csrf},cookie)).status,303);
 const detail=await (await get('/admin/inquiries?id='+id,cookie)).text();
 assert.match(detail,/مسئول آزمون/);assert.match(detail,/تماس آزمایشی/);assert.match(detail,/یادداشت تازه/);
 const dashboard=await (await get('/admin',cookie)).text();
 assert.match(dashboard,/صف اقدام روزانه/);assert.match(dashboard,/تماس آزمایشی/);
 const tracking=await (await post('/track?lang=en',{reference:id,email:payload.email})).text();
 assert.match(tracking,/Ready for follow-up/);assert.doesNotMatch(tracking,/مسئول آزمون|تماس آزمایشی|یادداشت تازه/);
});
test('twenty dedicated visitor pages, localized links, canonical URLs, and research without intake',async()=>{
 const {get,sql}=await flow();
 for(const locale of ['fa','en']){
  const root=locale==='fa'?'/':'/en/';
  for(const role of ['owner','project','investor','manufacturer','buyer','brand','partner','institution','expert','research']){
   const path=root+'visitors/'+role+'/';
   const response=await get(path);assert.equal(response.status,200);
   const html=await response.text();
   assert.ok(html.includes('lang="'+locale+'"'));
   assert.ok(html.includes('rel="canonical" href="https://dibamedia-site.tarkhani-saeid.workers.dev'+path+'"'));
   assert.ok(html.includes((locale==='fa'?'/en/':'/')+'visitors/'+role+'/'));
   if(role==='research'){assert.doesNotMatch(html,/class="join-card"/);assert.ok(html.includes(root+'activity/'));}
   else{assert.match(html,new RegExp('name="visitor" value="'+role+'"'));assert.equal((html.match(/class="join-card"/g)||[]).length,1);assert.match(html,/name="detail0"[^>]*required/);}
  }
 }
 assert.equal((await get('/visitors/unknown/')).status,404);
 assert.equal((await get('/en/visitors/owner')).status,301);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM inquiries').get().n,0);
 const sitemap=await (await get('/sitemap.xml')).text();assert.equal((sitemap.match(/<loc>/g)||[]).length,28);assert.ok(sitemap.includes("/en/catalog/"));assert.ok(sitemap.includes("/catalog/"));
});

test('activity centre: locale audience, category, scheduling, media access, and publication snapshot',async()=>{
 const {post,get,cookie,csrf,sql}=await flow();
 const img=crypto.randomUUID();
 sql.prepare("INSERT INTO media(id,object_key,mime,bytes,alt_fa,alt_en) VALUES (?,?,'image/png',4,'','')").run(img,'d1/'+img);
 sql.prepare("INSERT INTO media_files(id,filename,data) VALUES (?,'event.png',?)").run(img,new Uint8Array([1,2,3,4]));
 const base={id:'',revision:'0',csrf,title_fa:'',body_fa:'',title_en:'International event',body_en:'Commercial cooperation event',kind:'event',audience:'en',event_date:'2099-01-01',visible_from:'2099-01-01T12:00',image:img,link:'https://example.test/event',location_en:'Conference hall',location_fa:''};
 const admin=await (await get('/admin/updates?id=new',cookie)).text();assert.match(admin,/name="kind"/);assert.match(admin,/name="visible_from"/);assert.match(admin,/name="image"/);
 assert.equal((await post('/admin/updates/save',{...base,link:'javascript:alert(1)'},cookie)).status,400);
 assert.equal((await post('/admin/updates/save',{...base,event_date:'2026-02-30'},cookie)).status,400);
 assert.equal((await post('/admin/updates/save',base,cookie)).status,303);
 const id=sql.prepare('SELECT id FROM site_updates').get().id;
 assert.equal((await post('/admin/updates/publish',{id,revision:'0',csrf},cookie)).status,303);
 assert.equal((await get('/en/activity/'+id+'/')).status,404);
 assert.equal((await get('/media/'+img)).status,404);
 assert.doesNotMatch(await (await get('/en/')).text(),/International event/);
 const scheduled=await (await get('/admin/updates?id='+id,cookie)).text();assert.match(scheduled,/زمان‌بندی‌شده/);
 const active={...base,id,revision:'1',visible_from:'2000-01-01T00:00'};
 assert.equal((await post('/admin/updates/save',active,cookie)).status,303);
 assert.equal((await get('/en/activity/'+id+'/')).status,404);
 assert.equal((await post('/admin/updates/publish',{id,revision:'2',csrf},cookie)).status,303);
 const detail=await (await get('/en/activity/'+id+'/')).text();assert.match(detail,/International event/);assert.match(detail,/Conference hall/);assert.match(detail,/https:\/\/example\.test\/event/);
 assert.equal((await get('/media/'+img)).status,200);
 assert.equal((await get('/activity/'+id+'/')).status,404);
 assert.doesNotMatch(await (await get('/')).text(),/International event/);
 assert.match(await (await get('/en/')).text(),/International event/);
 assert.match(await (await get('/en/activity/?kind=event&q=International')).text(),/International event/);
 assert.doesNotMatch(await (await get('/en/activity/?kind=news')).text(),/International event/);
 assert.equal((await get('/en/activity/?kind=invalid')).status,400);
 assert.equal((await post('/admin/updates/save',{...active,revision:'3',title_en:'UNPUBLISHED EDIT'},cookie)).status,303);
 assert.doesNotMatch(await (await get('/en/activity/'+id+'/')).text(),/UNPUBLISHED EDIT/);
 assert.equal((await post('/admin/updates/unpublish',{id,revision:'4',csrf},cookie)).status,303);
 assert.equal((await get('/en/activity/'+id+'/')).status,404);
 assert.equal((await get('/media/'+img)).status,404);
});
