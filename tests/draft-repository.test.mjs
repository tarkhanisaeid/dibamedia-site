import test from 'node:test';
import assert from 'node:assert/strict';
import {saveDraft} from '../src/draft-repository.js';
const args={locale:'fa',section:'hero',value:{title:'دیبامدیا'},revision:0,actor:{email:'editor@example.com',role:'editor'}};
test('draft write never modifies published column',async()=>{
 const db={prepare(sql){assert.doesNotMatch(sql,/published/i);return {bind(...values){assert.equal(values[0],'fa:hero');return {run:async()=>({meta:{changes:1}})}}}}};
 assert.deepEqual(await saveDraft(db,args),{saved:true});
});
test('stale revision is reported as conflict',async()=>{
 const db={prepare(){return {bind(){return {run:async()=>({meta:{changes:0}})}}}}};
 assert.deepEqual(await saveDraft(db,{...args,revision:2}),{saved:false});
});
test('author and invalid locale rejected before database access',async()=>{
 await assert.rejects(saveDraft({}, {...args,actor:{email:'author@example.com',role:'author'}}),/Forbidden/);
 await assert.rejects(saveDraft({}, {...args,locale:'xx'}),TypeError);
});
