import test from 'node:test';
import assert from 'node:assert/strict';
import {historyView} from '../src/history-view.js';
const actor={email:'admin@example.test',role:'admin'};
test('history UI escapes stored text and separates draft from published',async()=>{
 const db={prepare(sql){if(sql.startsWith('SELECT revision FROM content')) return {bind(){return {first:async()=>({revision:2})}}};assert.match(sql,/LIMIT 30/);return {bind(locale,section){assert.equal(locale,'fa');assert.equal(section,'hero');return {all:async()=>({results:[{revision:1,actor:'a@example.test',created_at:'2026-12-12',snapshot:JSON.stringify({action:'save_draft',draft:{title:'<img src=x onerror=alert(1)>'},published:{title:'Public'}})}]})}}}}};
 const html=await historyView(db,{locale:'fa',section:'hero',actor});
 assert.match(html,/&lt;img/);
 assert.doesNotMatch(html,/<img/);
 assert.match(html,/Public/);
 assert.match(html,/نسخه 1/);
});
test('unknown sections and unauthorized actors are rejected',async()=>{
 await assert.rejects(historyView({}, {locale:'fa',section:'unknown',actor}),TypeError);
 await assert.rejects(historyView({}, {locale:'fa',section:'hero',actor:null}),/Forbidden/);
});
