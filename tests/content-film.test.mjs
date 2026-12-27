import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import matter from 'gray-matter';
import { store, record } from '../scripts/content/review.mjs';
import { prepare } from '../scripts/content/release.mjs';
import { startEntry } from '../workers/community/src/content-name.js';

const taxonomyPath='src/_data/projectTaxonomy.json';
const taxonomy=JSON.parse(readFileSync(taxonomyPath,'utf8'));
function film(){
  const {id,values}=startEntry('posts',"Mañana's Sky");
  return {id,sha:null,revision:null,values:{...values,date:'2026-08-30',summary:'A short film',img:'/img/stills/big-sword.jpg',
    imgAlt:'The sky',directors:['Alex Example'],tags:['drama','released'],body:['English **story**.'],
    es:{title:'El cielo de mañana',summary:'Un cortometraje',imgAlt:'El cielo',body:['Historia en español.']}}};
}
test('new film credits follow each localized description and never become frontmatter',()=>{
  const job=film();
  job.values.credits={crew:[{role:'Directed by',name:'Fran'}],cast:[{role:'Sky',name:'Luz'}]};
  job.values.es.credits={crew:[{role:'Dirección',name:'Fran'}],thanks:[{role:'',name:'Ana'}]};
  const {files,source}=prepare(job);
  const en=matter(source),es=matter(files.get('src/es/project/manana-s-sky.md'));
  assert.equal(en.data.credits,undefined);
  assert.equal(es.data.credits,undefined);
  assert.match(en.content,/English .*story[\s\S]*<h3>Crew<\/h3>[\s\S]*Directed by<\/span> <span>Fran[\s\S]*<h3>Cast<\/h3>/);
  assert.match(es.content,/Historia en español[\s\S]*<h3>Equipo<\/h3>[\s\S]*Dirección[\s\S]*<h3>Agradecimientos<\/h3>/);
  assert.doesNotMatch(es.content,/Luz/);
  assert.doesNotMatch(en.content,/Dirección/);
});

test('one film revision produces both linked pages and one new taxonomy entry',()=>{
  const job=film();
  assert.equal(job.id,'posts/manana-s-sky');
  const {files,source}=prepare(job);
  assert.equal(files.size,3);
  assert.equal(files.get('src/posts/manana-s-sky.md'),source);
  const en=matter(source), es=matter(files.get('src/es/project/manana-s-sky.md'));
  assert.deepEqual(JSON.parse(files.get(taxonomyPath)),{...taxonomy,projects:{...taxonomy.projects,'manana-s-sky':'film'}});
  assert.equal(files.get(taxonomyPath).replace('    "manana-s-sky": "film",\n',''),readFileSync(taxonomyPath,'utf8'));
  assert.deepEqual(en.data.tags,['drama','released']);
  assert.deepEqual(en.data.directors,job.values.directors);
  assert.equal(en.data.es,undefined);
  assert.equal(es.data.directors,undefined);
  assert.deepEqual(es.data.tags,['localized-project']);
  assert.equal(es.data.title,job.values.es.title);
  assert.equal(es.data.img, en.data.img);
  assert.equal(es.data.imgAlt,'El cielo');
  assert.equal(es.data.isProject,true);
  assert.deepEqual(es.data.date,en.data.date);
  assert.equal(es.data.language,'es');
  assert.equal(es.data.permalink,'/es/project/manana-s-sky.html');
  assert.deepEqual(es.data.localizedPaths,{en:'/project/manana-s-sky.html',es:es.data.permalink});
  assert.match(en.content,/English \*\*story\*\*/);
  assert.match(es.content,/Historia en español/);
  assert.ok(!existsSync('src/'+job.id+'.md'));
  assert.deepEqual(JSON.parse(readFileSync(taxonomyPath,'utf8')),taxonomy);
});
test('private partial film survives reopen, stale writes, completion and discard',t=>{
  const dir=mkdtempSync(join(tmpdir(),'film-draft-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const drafts=store(dir);
  const job=film();
  const first=drafts.open(job.id,true);
  const saved=drafts.save({...first,values:startEntry('posts',job.values.title).values});
  assert.equal(drafts.open(job.id).values.es.title,job.values.title);
  assert.ok(drafts.list().some(row=>row.id===job.id && row.draft));
  assert.throws(()=>drafts.save(job),/changed/);
  assert.throws(()=>prepare(saved));
  const ready=drafts.save({...saved,values:job.values});
  assert.equal(prepare(ready).files.size,3);
  assert.equal(drafts.discard(ready),null);
  assert.ok(!drafts.list().some(row=>row.id===job.id));
  assert.throws(()=>drafts.open('posts/stall-d',true),/already/);
  assert.throws(()=>drafts.open('posts/stalld',true),/already/);
  assert.throws(()=>drafts.open('es/manana-s-sky',true));
});
test('film publishing rejects incomplete, conflicting and untrusted values in either language',()=>{
  for(const change of [
    v=>delete v.es,v=>delete v.es.summary,v=>v.es.body=[''],v=>v.es.imgAlt='',v=>v.es.permalink='/oops/',
    v=>v.es.blocks=[{position:'end',text:'<script>bad()</script>'}],v=>v.es.body=['{{env}}'],
    v=>v.tags=['unknown'],v=>v.tags=['released','coming-soon'],v=>v.tags=['news'],v=>v.title='Other URL',v=>v.directors=['Alex','Alex'],
    v=>v.directors=[],v=>v.date='2026-02-30',v=>v.es.img='/img/stills/big-sword.jpg',v=>v.es.tags=['posts'],
    v=>v.layout='admin',v=>v.body=['---\npermalink: /\n---']
  ]){
    const job=film();change(job.values);
    assert.throws(()=>prepare(job),undefined,String(change));
  }
  assert.throws(()=>prepare({...film(),id:'posts/big-sword'}));
  assert.throws(()=>prepare({...film(),id:'posts/../other'}));
  assert.throws(()=>prepare({...film(),sha:record('posts/big-sword').sha}));
  assert.throws(()=>startEntry('posts','☀️'));
  const upload='/img/content/'+'a'.repeat(64)+'.webp';
  const job=film();job.values.img=upload;
  assert.deepEqual([...prepare(job).uploads.keys()],[upload]);
});

test('new preview media respects its format and share links must match the provider',()=>{
  const job=film();
  const mp4='/img/project-videos/accessory.mp4';
  const webm='/img/project-videos/accessory.webm';
  Object.assign(job.values,{hoverVideoWebm:webm,hoverVideoMp4:mp4,og_video:mp4});
  assert.ok(prepare(job).source.includes(webm));
  for(const change of [{hoverVideoWebm:mp4},{hoverVideoMp4:webm},{og_video:'/img/movie.mov'},
    {projectVideos:[{heading:'Trailer',type:'youtube',id:'https://unrelated.example/'}]}]){
    assert.throws(()=>prepare({...job,values:{...job.values,...change}}));
  }
});

test('festival results on a new bilingual film use the page language and stay in the body',()=>{
  const job=film();
  const festival={festival:'Spring',year:'2027',results:[{type:'selection'}]};
  job.values.awards=[festival];
  job.values.es.awards=[{...festival,results:[{type:'nomination',detail:'Mejor sonido'}]}];
  const {source,files}=prepare(job);
  const en=matter(source),es=matter(files.get('src/es/project/manana-s-sky.md'));
  assert.equal(en.data.awards,undefined);
  assert.match(en.content,/### Festival Selections[\s\S]+Official Selection/);
  assert.match(es.content,/### Nominaciones[\s\S]+Nominación a Mejor sonido/);
  assert.doesNotMatch(en.content,/Nominación/);
});
