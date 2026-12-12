import test from 'node:test';
import assert from 'node:assert/strict';
import {publishedContent} from '../src/content.js';
test('reader selects published content only and binds locale',async()=>{
 const db={prepare(sql){
 assert.match(sql,/published IS NOT NULL/);
 assert.doesNotMatch(sql,/draft/);
 return {bind(locale){assert.equal(locale,'fa');return {all:async()=>({results:[{section:'hero',published:'{"title":"دیبامدیا"}'}]})}}};
 }};
 assert.deepEqual(await publishedContent(db,'fa'),[{section:'hero',content:{title:'دیبامدیا'}}]);
});
test('unsupported locale rejected',async()=>{
 await assert.rejects(publishedContent({},'other'),TypeError);
});
