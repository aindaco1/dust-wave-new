import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startEntry } from '../workers/community/src/content-name.js';
import { pageFor } from '../scripts/content/review.mjs';

test('new films and stories follow the same slug policy as their public URLs',()=>{
  for(const kind of ['posts','news']){
    const {id,values}=startEntry(kind,"  Mañana's Sky & Sea  ");
    assert.equal(id,kind+'/manana-s-sky-and-sea');
    assert.equal(values.title,"Mañana's Sky & Sea");
    assert.equal(pageFor({kind,values}),(kind==='posts'?'/project/':'/')+id.split('/')[1]+'.html');
  }
});
test('a member filename comes from the name and never replaces the display spelling',()=>{
  assert.deepEqual(startEntry('members','María León'),{id:'members/maria-leon',values:{name:'María León'}});
});
test('blank, unusable and overlong identifiers and non-interactive collections are rejected',()=>{
  for(const text of ['','  ','***','{{template}}','a'.repeat(126)])assert.throws(()=>startEntry('news',text));
  for(const kind of ['digests','es','../'])assert.throws(()=>startEntry(kind,'Another entry'));
});
