import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup} from './d1-fixture.mjs';
test('membership intake schema is repeatable and linked to existing inquiries',()=>{
 const {sql}=setup();
 const migration=readFileSync('migrations/membership-intake.sql','utf8');
 sql.exec(migration);sql.exec(migration);
 sql.exec("INSERT INTO inquiries(id,locale,name,organization,email,asset,market,service,rights,description) VALUES('sample','fa','Test','Test','test@example.invalid','game','both','partner','owner','Test description')");
 const insert=sql.prepare("INSERT INTO membership_applications(inquiry_id,requested_type,legal_identity,representative,capabilities) VALUES(?,?,?,?,?)");
 assert.throws(()=>insert.run('missing','network','Test','Test','Test'));
 assert.throws(()=>insert.run('sample','invalid','Test','Test','Test'));
 insert.run('sample','network','Test','Test','Test');
 assert.equal(sql.prepare("SELECT status FROM membership_applications WHERE inquiry_id='sample'").get().status,'submitted');
 assert.throws(()=>sql.exec("INSERT INTO membership_document_acceptances(inquiry_id,document_id,document_version) VALUES('sample','missing',1)"));
 sql.close();
});
