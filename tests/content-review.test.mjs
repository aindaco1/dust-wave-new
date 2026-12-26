import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { library, record, revise, store, pageFor } from '../scripts/content/review.mjs';

test('all four collections and translated projects keep their original source bytes', () => {
  const items = library();
  for (const [kind,min] of Object.entries({members:35,news:31,posts:47,digests:15})) {
    const rows = items.filter(i => i.kind === kind);
    assert.ok(rows.length >= min);
    for (const item of rows) {
      const row = record(item.id);
      assert.equal(revise(row,row.values),row.source,item.id);
      assert.ok(pageFor(row).startsWith('/'));
      if (kind === 'posts') {
        assert.ok(item.translated);
        const spanish = record('es/'+pageFor(row).split('/').at(-1).slice(0,-5));
        assert.equal(revise(spanish,spanish.values),spanish.source);
        assert.match(pageFor(spanish),/^\/es\/project\//);
      }
    }
  }
});

test('private drafts require matching source and revision, and cannot touch site files', t => {
  const dir = mkdtempSync(join(tmpdir(),'dust-content-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const review = store(dir);
  const row = review.open('members/ben-arndt');
  const old = readFileSync('src/members/ben-arndt.md','utf8');
  const update = {...row,values:{...row.values,name:'For review'}};
  const draft = review.save(update);
  assert.equal(review.open(row.id).values.name,'For review');
  assert.throws(()=>review.save(update),/changed/);
  assert.throws(()=>review.save({...draft,sha:'stale'}),/changed/);
  assert.equal(review.discard(draft).values.name,row.values.name);
  assert.equal(readFileSync('src/members/ben-arndt.md','utf8'),old);
  assert.throws(()=>review.open('posts/../members/ben-arndt'));
  assert.throws(()=>review.save({...update,id:'posts/new-project',sha:null}));
  assert.throws(()=>review.save({...update,id:'news/../../outside',sha:null}));
  assert.ok(!existsSync(join(dir,'../outside.md')));
});

test('editing prose preserves embeds and rejects executable markup or a new template', () => {
  const news = record('news/dead-ballerina-red-razor-las-cruces-2027');
  const changed = structuredClone(news.values);
  changed.body[0]='**Local** story.';
  assert.equal(revise(news,changed),news.source.replace(news.values.body[0],changed.body[0]));
  for (const line of ['{% include "x" %}','<script>alert(1)</script>','[x](javascript:alert)']) {
    changed.body[0]=line;
    assert.throws(()=>revise(news,changed));
  }
  assert.throws(()=>revise(news,{...news.values,layout:'layouts/custom.njk'}));
  assert.throws(()=>revise(news,{...news.values,img:'/img/../data.json'}));
  assert.throws(()=>revise(news,{...news.values,date:'2027-02-31'}));
});

test('plain HTML paragraphs retain their original wrappers and rich text', () => {
  const row = record('posts/big-sword');
  const values = structuredClone(row.values);
  assert.ok(values.body.length);
  values.body[0]='A **local** edit';
  const result = revise(row,values);
  assert.equal(result,row.source.replace(row.values.body[0],'A <strong>local</strong> edit'));
});

test('new members and news use separate filenames, other collections stay edit only', t=>{
  const dir=mkdtempSync(join(tmpdir(),'content-create-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const review=store(dir);
  const story=review.open('news/local-review-story',true);
  story.values={title:'Temporary headline',date:'2026-12-05',summary:'Description',img:'/img/stills/big-sword.jpg',body:['First paragraph']};
  const saved=review.save(story);
  assert.equal(pageFor(saved),'/temporary-headline.html');
  assert.equal(saved.path,'src/news/local-review-story.md');
  assert.throws(()=>review.open(story.id,true),/already/);
  assert.equal(review.discard(saved),null);
  assert.ok(!existsSync(saved.path));
  const member=review.open('members/local-test-member',true);
  member.values.name='Local test';
  member.values.img='/img/about/ben.jpg';
  assert.ok(review.save(member).revision);
  assert.throws(()=>review.open('posts/new-film',true));
  assert.throws(()=>review.open('digests/new-digest',true));
  assert.throws(()=>review.open('news/digests/diy-digest-1'));
});
