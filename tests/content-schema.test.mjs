import test from 'node:test';
import assert from 'node:assert/strict';
import {sectionSchema,validateContent} from '../src/content-schema.js';
test('all twenty-one sections have unique identifiers',()=>{
 assert.equal(sectionSchema.length,21);
 assert.equal(new Set(sectionSchema.map(s=>s.id)).size,21);
});
test('valid bilingual text is preserved',()=>{
 assert.deepEqual(validateContent('hero',{title:'دیبامدیا',description:'Diba Media'}),{title:'دیبامدیا',description:'Diba Media'});
});
test('unknown sections and fields are rejected',()=>{
 assert.throws(()=>validateContent('unknown',{title:'x'}),TypeError);
 assert.throws(()=>validateContent('hero',{unexpected:'x'}),TypeError);
});
test('invalid field types and oversized text are rejected',()=>{
 assert.throws(()=>validateContent('hero',{title:42}),TypeError);
 assert.throws(()=>validateContent('hero',{title:'x'.repeat(10001)}),TypeError);
});
