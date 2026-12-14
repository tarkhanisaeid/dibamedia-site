import test from 'node:test';
import assert from 'node:assert/strict';
import {transitionOffer} from '../src/commercial-offers.js';
const data={id:'12345678-1234-4234-8234-123456789abc',from_stage:'draft',to_stage:'review',revision:'0',note:'Review'};
const actor={role:'admin',email:'admin'};
test('reject buyer',async()=>assert.rejects(transitionOffer(null,data,{role:'buyer'}),TypeError));
test('reject skipped approval',async()=>assert.rejects(transitionOffer(null,{...data,to_stage:'sent'},actor),TypeError));
test('reject invalid revision',async()=>assert.rejects(transitionOffer(null,{...data,revision:'-1'},actor),TypeError));
test('reject oversized note',async()=>assert.rejects(transitionOffer(null,{...data,note:'x'.repeat(2001)},actor),TypeError));
test('batch uses expected revision and event guard',async()=>{
 const statements=[];
 const db={prepare(sql){return {bind(...args){const s={sql,args};statements.push(s);return s}}},async batch(items){assert.equal(items.length,2);return items.map(()=>({meta:{changes:1}}))}};
 assert.equal((await transitionOffer(db,data,actor)).saved,true);
 assert.match(statements[0].sql,/revision=\?/);
 assert.match(statements[1].sql,/EXISTS/);
 assert.equal(statements[0].args[0],statements[1].args.at(-1));
});
test('stale revision reports conflict',async()=>{
 const db={prepare(){return {bind(){return {}}}},async batch(){return [{meta:{changes:0}},{meta:{changes:0}}]}};
 assert.equal((await transitionOffer(db,data,actor)).saved,false);
});
