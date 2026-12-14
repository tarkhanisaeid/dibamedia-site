import test from 'node:test';
import assert from 'node:assert/strict';
import {addDealEvent,listDealEvents} from '../src/deal-room.js';
const id='12345678-1234-4234-8234-123456789abc';
const actor={role:'admin',email:'test-admin'};
const data={opportunity_id:id,kind:'meeting',subject:'Meeting',body:'Notes'};
test('rejects non-admin',async()=>assert.rejects(addDealEvent(null,data,{role:'buyer'}),TypeError));
test('rejects invalid kind',async()=>assert.rejects(addDealEvent(null,{...data,kind:'invalid'},actor),TypeError));
test('rejects oversized subject',async()=>assert.rejects(addDealEvent(null,{...data,subject:'x'.repeat(181)},actor),TypeError));
test('rejects invalid opportunity',async()=>assert.rejects(listDealEvents(null,'bad'),TypeError));
test('binds event and reports missing opportunity',async()=>{
 let args;
 const db={prepare:sql=>{assert.match(sql,/FROM crm_opportunities WHERE id=\?/);return {bind:(...a)=>{args=a;return {run:async()=>({meta:{changes:0}})}}}}};
 assert.equal((await addDealEvent(db,data,actor)).saved,false);
 assert.deepEqual(args.slice(1),['meeting','Meeting','Notes','test-admin',id]);
});
