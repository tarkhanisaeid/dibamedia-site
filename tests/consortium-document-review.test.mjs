import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './d1-fixture.mjs';
import {documentAdmin,publishDocument,publicDocuments} from '../src/consortium-documents.js';
test('imported draft can be reviewed and explicitly approved',async()=>{
 const {db,sql}=setup();
 sql.exec(readFileSync('migrations/consortium-document-drafts-1405.sql','utf8'));
 const admin={role:'admin',email:'test@example.invalid',csrf:'test'};
 const id='strategy-1405-v1-membership';
 assert.equal(await publicDocuments(db,'fa'),'');
 assert.match(await documentAdmin(db,admin),/ذخیره به عنوان پیش‌نویس جدید/);
 await assert.rejects(publishDocument(db,{id,confirm:'no'},admin));
 await assert.rejects(publishDocument(db,{id,confirm:'yes'},{role:'member'}));
 assert.equal((await publishDocument(db,{id,confirm:'yes'},admin)).saved,true);
 assert.match(await publicDocuments(db,'fa'),/چارچوب پیشنهادی عضویت/);
 assert.equal(sql.prepare("SELECT count(*) n FROM consortium_documents WHERE status='draft'").get().n,3);
 sql.close();
});
