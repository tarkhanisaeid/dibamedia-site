import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createGrant,activateGrant,validateGrant} from '../src/ip-rights.js';
import {matrixCell} from '../src/ip-rights-matrix.js';
const ip='12345678-1234-4234-8234-123456789abc',actor={role:'admin',email:'admin'};
const data={ip_id:ip,right_type:'digital',territory:'CN',exclusivity:'exclusive',licensee:'Test',starts_on:'2027-01-01',ends_on:'2030-01-01'};
test('invalid date and reversed interval rejected',()=>{assert.throws(()=>validateGrant({...data,starts_on:'2027-02-30'}));assert.throws(()=>validateGrant({...data,ends_on:'2026-01-01'}));});
test('matrix does not infer availability',()=>assert.equal(matrixCell([],'digital','CN').state,'unknown'));
test('world matrix detects national exclusivity',()=>assert.equal(matrixCell([{...data,status:'active'}],'digital','WORLD').state,'exclusive'));
test('SQLite activation blocks overlapping worldwide rights',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
 sql.exec('CREATE TABLE ip_catalog(id TEXT PRIMARY KEY); CREATE TABLE crm_opportunities(id TEXT PRIMARY KEY); CREATE TABLE commercial_offer_rights(grant_id TEXT);');
 sql.exec(readFileSync(new URL('../migrations/ip-rights.sql',import.meta.url),'utf8'));
 sql.prepare('INSERT INTO ip_catalog VALUES(?)').run(ip);
 const db={prepare(q){return {bind(...args){return {async run(){return {meta:{changes:Number(sql.prepare(q).run(...args).changes)}}}}}}}};
 const a=await createGrant(db,data,actor);assert.equal(a.saved,true);assert.equal((await activateGrant(db,a.id,0,actor)).saved,true);
 const b=await createGrant(db,{...data,territory:'WORLD',exclusivity:'nonexclusive'},actor);assert.equal(b.saved,true);assert.equal((await activateGrant(db,b.id,0,actor)).saved,false);
 const c=await createGrant(db,{...data,territory:'RU'},actor);assert.equal((await activateGrant(db,c.id,0,actor)).saved,true);
 await assert.rejects(activateGrant(db,c.id,1,{role:'buyer'}),TypeError);
 }finally{sql.close();}
});
