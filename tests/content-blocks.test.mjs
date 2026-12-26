import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {importDigest} from '../workers/community/src/import-digest.js';
import {record,revise} from '../scripts/content/review.mjs';
import {checkBlock} from '../workers/community/src/blocks.js';

test('a generator file maps into the existing issue and preserves the entire body',()=>{
  for(const n of [14,15]){
    const row=record('digests/diy-digest-'+n);
    const issue=importDigest(readFileSync(row.path,'utf8'));
    assert.equal(issue.id,row.id);
    assert.equal(issue.values.issue,row.doc.body);
    assert.equal(revise(row,issue.values),row.source);
    assert.match(issue.values.issue,/Release: TBD/);
    assert.throws(()=>importDigest(row.source.replace('title:','permalink: /override\ntitle:')));
    assert.throws(()=>importDigest(row.source.replace('title:','title: duplicate\ntitle:')));
  }
});

test('mixed blocks keep the surrounding source and never accept executable content',()=>{
  const row=record('news/dead-ballerina-red-razor-las-cruces-2027');
  const block={position:'end',text:'**First**\n\n<section><p>Editorial copy</p></section>'};
  assert.equal(revise(row,{...row.values,blocks:[block]}),row.source+'\n\n'+block.text+'\n');
  for(const text of ['<script>alert(1)</script>','<img src=x onerror="x">','{% include file %}','<svg onload="x"/>',
    '<iframe src="https://example.test/"></iframe>','<a href="jav&#97;script:run()">x</a>',
    '<iframe srcdoc="<script>bad()</script>"></iframe>', '[link](javascript:foo)','<button formaction="x">Submit</button>']){
    assert.throws(()=>checkBlock(text));
  }
});
