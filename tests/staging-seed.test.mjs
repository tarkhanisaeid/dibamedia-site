import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {assertTarget,generateSeed} from '../preview/staging-seed.mjs';
test('staging target rejects production and arbitrary names',()=>{
 assert.throws(()=>assertTarget('dibamedia-staging-db','7d38f4c1-42a1-45a8-b36a-0e9a9c908e4a'));
 assert.throws(()=>assertTarget('dibamedia-cms','11111111-1111-4111-8111-111111111111'));
 assert.throws(()=>assertTarget('dibamedia-staging-db','bad'));
 assert.doesNotThrow(()=>assertTarget('dibamedia-staging-db','11111111-1111-4111-8111-111111111111'));
});
test('synthetic seed creates seven isolated accounts with hashed unique credentials',()=>{
 const db=new DatabaseSync(':memory:');
 try{
 db.exec('PRAGMA foreign_keys=ON');
 const {sql,accounts}=generateSeed();
 db.exec(sql);
 assert.equal(accounts.length,7);
 assert.equal(new Set(accounts.map(a=>a.key)).size,7);
 for(const a of accounts){
 assert.ok(a.email.endsWith('@example.invalid'));
 assert.ok(!sql.includes(a.key));
 const row=db.prepare('SELECT * FROM admin_staff WHERE id=?').get(a.id);
 assert.equal(row.status,'active');
 assert.equal(row.role,a.role);
 assert.equal(row.credential_digest,createHash('sha256').update(a.key).digest('hex'));
 }
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM staff_work_items').get().n,0);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM admin_staff_sessions').get().n,0);
 }finally{db.close();}
});
