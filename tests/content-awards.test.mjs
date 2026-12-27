import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {record,library,pageFor,revise} from '../scripts/content/review.mjs';
import {prepare} from '../scripts/content/release.mjs';
import {applyAwards,festivals} from '../workers/community/src/content-awards.js';
import {markdown} from '../workers/community/src/markdown.js';

const event={festival:'Cine & Música',year:'2028',url:'https://example.org/fest',
  results:[{type:'award',detail:'Best Short'},{type:'selection'}],
  image:'/img/long_night/alpine-short.png',alt:'An award for “Cine & Música”'};
const edited=(row,...awards)=>revise(row,{...row.values,awards});
const view=source=>parseHTML(markdown.render(source)).document;

test('every English and Spanish project can add a festival without rewriting the old material',()=>{
  for(const item of library().filter(i=>i.kind==='posts')){
    const en=record(item.id);
    for(const row of [en,record('es/'+pageFor(en).split('/').at(-1).slice(0,-5))]){
      const body=row.doc.body;
      assert.equal(edited(row),row.source);
      const prior=festivals(body);
      const next=applyAwards(body,[event],row.kind);
      assert.equal(festivals(next).length,prior.length+1,row.id);
      const doc=view(next);
      assert.equal(doc.querySelectorAll('.film-awards').length,1,row.id);
      const first=doc.querySelector('.film-awards section');
      assert.equal(first.querySelector('h4 a').textContent,'2028 Cine & Música');
      assert.equal(first.querySelector('li:last-child').textContent,row.kind==='es'?'Selección oficial':'Official Selection');
      assert.equal(first.querySelector('img').getAttribute('alt'),event.alt);
      assert.ok(edited(row,event).includes(next));
      if(prior.length){
        const extended=applyAwards(body,[{target:'0',results:[{type:'nomination',detail:'Music'}]}],row.kind);
        assert.deepEqual(festivals(extended),prior);
        assert.ok(extended.includes('Music'));
        assert.equal(view(extended).querySelectorAll('.film-awards img').length,view(body).querySelectorAll('.film-awards img').length);
      }
    }
  }
});

test('existing artwork, links and a simultaneous body edit survive a new result and staged art',()=>{
  const row=record('posts/dead-ballerina'),values=structuredClone(row.values);
  const image='/img/content/'+'b'.repeat(64)+'.webp';
  const i=values.body.findIndex(b=>b.includes('2027 Las Cruces International Film Festival'));
  values.body[i]=values.body[i].replace('2027 Las Cruces','Las Cruces');
  values.awards=[{target:'0',results:[{type:'award',detail:'Sound'}],image,alt:'Sound award'}];
  const {source,uploads}=prepare({id:row.id,sha:row.sha,values});
  assert.equal(uploads.get(image),image);
  const first=view(source).querySelector('.film-awards section');
  assert.equal(first.querySelector('h4 a').textContent,'Las Cruces International Film Festival');
  assert.match(first.textContent,/Sound/);
  assert.equal(first.querySelectorAll('img').length,2);
  assert.ok(source.includes('red-razor-on-soft-skin.html'));
  assert.equal(festivals(source).length,4);
});

test('reject malformed, unsafe, misplaced or missing artwork and stale event references',()=>{
  const row=record('posts/long-night');
  for(const change of [{url:'javascript:alert(1)'},{url:'https://example.com/{{x}}'},{year:'abc'},
    {festival:'[x](javascript:x)'},{results:[{type:'award'}]},{results:[{type:'other'}]},
    {results:[{type:'award',detail:'<img>'}]},{image:'/img/../secret.png'},{image:'/img/missing.jpg'},
    {alt:''},{alt:'{% include "file" %}'},{unknown:'abc'}]){
    assert.throws(()=>edited(row,{...event,...change}),{status:422});
  }
  assert.throws(()=>edited(row,{target:'99',results:event.results}),{status:422});
  assert.throws(()=>edited(record('news/big-sword-fantastic-pitches-finalist'),event),{status:422});
});

test('custom paragraphs survive additions and duplicate events are rejected',()=>{
  const body=record('posts/long-night').doc.body.replace('### Awards & Festival Selections','### Awards & Festival Selections\n\nFestival highlights.');
  assert.ok(applyAwards(body,[event],'posts').includes('Festival highlights.'));
  assert.throws(()=>applyAwards(body,[{...event,festival:'Way Out West Film Fest',year:'2025'}],'posts'),{status:422});
  assert.throws(()=>applyAwards(body,[event,event],'posts'),{status:422});
});

test('artwork alt text cannot add attributes and is preserved as plain text',()=>{
  const alt='" onerror="caption';
  const img=view(applyAwards('',[{...event,alt}],'posts')).querySelector('img');
  assert.equal(img.getAttribute('alt'),alt);
  assert.equal(img.hasAttribute('onerror'),false);
});
