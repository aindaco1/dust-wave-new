import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepare} from '../scripts/content/release.mjs';
import {record} from '../scripts/content/review.mjs';
import {importDigest} from '../workers/community/src/import-digest.js';

test('publisher checks revisions, paths, URL stability and generator assets',()=>{
  const item=record('news/dead-ballerina-red-razor-las-cruces-2027');
  const job={id:item.id,sha:item.sha,values:{...item.values,blocks:[{position:'start',text:'**Opening**'}]}};
  assert.ok(prepare(job).source.includes('**Opening**'));
  assert.throws(()=>prepare({...job,sha:null}));
  assert.throws(()=>prepare({...job,values:{...job.values,title:'Different page'}}));
  const issue=importDigest(readFileSync('src/news/digests/diy-digest-15.md','utf8').replace('Digest 15','Digest 777'));
  issue.sha=null;
  const path='/img/digest/header/digest-header-777.jpg';
  issue.values.img=path;
  assert.throws(()=>prepare(issue),/Header Image/);
  issue.values.assets={[path]:'/img/content/'+'1'.repeat(64)+'.jpeg'};
  const result=prepare(issue);
  assert.ok(result.source.endsWith(issue.values.issue));
  assert.deepEqual([...result.uploads.keys()],[path]);
  issue.values.assets['/.github/workflows/content.yml']=issue.values.assets[path];
  assert.throws(()=>prepare(issue));
});
