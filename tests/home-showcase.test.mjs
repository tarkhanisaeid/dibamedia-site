import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './d1-fixture.mjs';
import {publicShowcase,setShowcaseStatus} from '../src/home-showcase.js';
test('showcase only exposes published slides in requested language and order',async()=>{
 const {db,sql}=setup();
 const insert=sql.prepare('INSERT INTO home_showcase(id,locale,title,media_id,destination,position,status,actor) VALUES(?,?,?,?,?,?,?,?)');
 for(const [id,locale,title,pos,status] of [['a','fa','Second',2,'published'],['b','fa','First',1,'published'],['c','en','English',0,'published'],['d','fa','Private',0,'draft']])insert.run(id,locale,title,'test-media','/catalog/',pos,status,'test@example.invalid');
 const html=await publicShowcase(db,'fa');assert.ok(html.indexOf('First')>=0&&html.indexOf('First')<html.indexOf('Second'));assert.doesNotMatch(html,/Private|English/);
 const admin={role:'admin',email:'test@example.invalid'};
 await assert.rejects(setShowcaseStatus(db,{id:'a',status:'withdrawn',confirm:'yes'},{role:'member'}));
 await assert.rejects(setShowcaseStatus(db,{id:'a',status:'withdrawn'},admin));
 assert.equal(await setShowcaseStatus(db,{id:'a',status:'withdrawn',confirm:'yes'},admin),true);
 assert.doesNotMatch(await publicShowcase(db,'fa'),/Second/);
 assert.match(await publicShowcase(db,'en'),/English/);
});
