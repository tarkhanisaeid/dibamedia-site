import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './d1-fixture.mjs';
import {saveDraft} from '../src/draft-repository.js';
import {publishContent,restoreRevision,listRevisions} from '../src/revision-repository.js';
import {publishedContent} from '../src/content.js';

const actor={email:'admin@example.test',role:'admin'};
const args={locale:'fa',section:'hero',value:{title:'دیبامدیا'},revision:0,actor};
const next=(revision,extra={})=>({...args,revision,...extra});
test('draft, publish, edit, restore and republish preserve atomic revision history',async()=>{
 const {db,sql}=setup();
 assert.deepEqual(await saveDraft(db,args),{saved:true});
 assert.deepEqual(await publishedContent(db,'fa'),[]);
 assert.deepEqual(await publishContent(db,next(1)),{saved:true});
 assert.deepEqual(await publishedContent(db,'fa'),[{section:'hero',content:{title:'دیبامدیا'}}]);
 assert.deepEqual(await saveDraft(db,next(2,{value:{title:'تغییر جدید'}})),{saved:true});
 assert.equal((await publishedContent(db,'fa'))[0].content.title,'دیبامدیا');
 assert.deepEqual(await publishContent(db,next(3)),{saved:true});
 assert.deepEqual(await restoreRevision(db,next(4,{targetRevision:2})),{saved:true});
 assert.equal((await publishedContent(db,'fa'))[0].content.title,'تغییر جدید');
 assert.deepEqual(await publishContent(db,next(5)),{saved:true});
 assert.equal((await publishedContent(db,'fa'))[0].content.title,'دیبامدیا');
 const history=await listRevisions(db,args);
 assert.deepEqual(history.map(r=>r.revision),[6,5,4,3,2,1,0]);
 assert.deepEqual(history.map(r=>r.snapshot.action),['publish','restore_draft','publish','save_draft','publish','save_draft','baseline']);
 assert.equal(history[1].snapshot.published.title,'تغییر جدید');
 assert.equal(history[1].snapshot.draft.title,'دیبامدیا');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM audit_log').get().n,6);
});
test('stale writes never add phantom history or audit records',async()=>{
 const {db,sql}=setup();
 assert.deepEqual(await saveDraft(db,args),{saved:true});
 assert.deepEqual(await saveDraft(db,args),{saved:false});
 assert.deepEqual(await publishContent(db,args),{saved:false});
 assert.deepEqual(await saveDraft(db,next(9,{locale:'en'})),{saved:false});
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM content').get().n,1);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM revisions').get().n,2);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM audit_log').get().n,1);
});
test('role enforcement and input validation precede any database write',async()=>{
 const {db,sql}=setup();
 const editor={email:'editor@example.test',role:'editor'};
 await assert.rejects(saveDraft(db,{...args,actor:{...actor,role:'author'}}),/Forbidden/);
 await assert.rejects(saveDraft(db,{...args,locale:'xx'}),TypeError);
 await assert.rejects(publishContent(db,{...args,actor:editor}),/Forbidden/);
 await assert.rejects(restoreRevision(db,{...args,actor:editor,targetRevision:0}),/Forbidden/);
 await assert.rejects(saveDraft(db,{...args,value:{unsafe:42}}),TypeError);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM content').get().n,0);
 assert.deepEqual(await saveDraft(db,{...args,actor:editor}),{saved:true});
});
test('transaction rolls back draft and history if audit insertion fails',async()=>{
 const {db,sql}=setup();
 sql.exec("CREATE TRIGGER fail_audit BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT,'audit failure'); END");
 await assert.rejects(saveDraft(db,args),/audit failure/);
 for(const table of ['content','revisions','audit_log'])assert.equal(sql.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
});
test('existing content ID and independent language are respected',async()=>{
 const {db,sql}=setup();
 sql.prepare('INSERT INTO content(id,locale,section,draft,revision) VALUES(?,?,?,?,?)').run('legacy-id','fa','hero','{"title":"قدیمی"}',3);
 assert.deepEqual(await saveDraft(db,next(3)),{saved:true});
 assert.deepEqual(await saveDraft(db,next(0,{locale:'en',value:{title:'English'}})),{saved:true});
 assert.deepEqual(await publishContent(db,next(4)),{saved:true});
 assert.deepEqual(await publishedContent(db,'en'),[]);
 assert.equal(sql.prepare("SELECT id FROM content WHERE locale='fa'").get().id,'legacy-id');
 assert.deepEqual((await listRevisions(db,args)).map(r=>r.revision),[5,4,3]);
 assert.deepEqual((await listRevisions(db,{...args,before:5})).map(r=>r.revision),[4,3]);
});
