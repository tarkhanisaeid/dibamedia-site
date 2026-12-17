import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
test('document import is draft-only and repeatable',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync('migrations/consortium-documents.sql','utf8'));
 db.exec("INSERT INTO consortium_documents(id,category,locale,title,body,version,status,actor) VALUES('existing','membership','fa','Existing','Existing',1,'published','admin')");
 const seed=readFileSync('migrations/consortium-document-drafts-1405.sql','utf8');
 db.exec(seed);db.exec(seed);
 assert.equal(db.prepare("SELECT count(*) n FROM consortium_documents WHERE status='draft'").get().n,4);
 assert.equal(db.prepare("SELECT count(*) n FROM consortium_documents WHERE status='published'").get().n,1);
 assert.equal(db.prepare("SELECT version FROM consortium_documents WHERE id='strategy-1405-v1-membership'").get().version,2);
 db.close();
});
