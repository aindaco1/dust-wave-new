import { test } from 'node:test';
import assert from 'node:assert/strict';
import { library, record, revise, pageFor } from '../scripts/content/review.mjs';
import { readCredits } from '../scripts/content/credits.mjs';
import { editorProse } from '../src/js/community/content-prose.js';
import { markdownToEditorHtml, isSafeEditorHref } from '../shared/dust-wave-platform/packages/admin-shell/src/editor-codec.js';

test('the full article supplies safe reference links to individual paragraphs, including across embeds',()=>{
  const row=record('news/dead-ballerina-red-razor-las-cruces-2027');
  const text=row.values.body[2];
  const para=editorProse(text,row,isSafeEditorHref);
  const html=markdownToEditorHtml(para.value);
  assert.match(html,/<a href="\/project\/dead-ballerina.html"><em>Dead Ballerina<\/em><\/a>/);
  assert.match(html,/<a href="\/project\/red-razor-on-soft-skin.html"><em>Red Razor on Soft Skin<\/em><\/a>/);
  const edited=para.restore(para.value.replaceAll('_','*')+' More.');
  assert.equal(edited,text+' More.');
  const values=structuredClone(row.values);
  values.body[2]=edited;
  assert.equal(revise(row,values),row.source.replace(text,edited));
  const mixed=editorProse('[A][Learn More] [a][] [a] [x][bad] [y][missing] [a](/other)',{references:{
    'LEARN MORE':'/info',A:'https://example.org',BAD:'javascript:alert(1)'
  }},isSafeEditorHref);
  assert.equal(mixed.value,'[A](/info) [a](https://example.org) [a](https://example.org) [x][bad] [y][missing] [a](/other)');
  assert.equal(mixed.restore('[New](/other)'), '[New](/other)');
});

test('relative links use public paths and keep their original spelling on save',()=>{
  const row=record('news/the-haunters-awards');
  const before=row.values.body[0],para=editorProse(before,{url:pageFor(row)},isSafeEditorHref);
  assert.ok(para.value.includes('[The Haunters](/project/the-haunters.html)'));
  assert.equal(para.restore(para.value+' More.'),before+' More.');
  const unsafe='[bad](javascript:alert) [bad](//outside.test) [x][unsafe]';
  assert.equal(editorProse(unsafe,{url:'/news.html',references:{UNSAFE:'data:stuff'}},isSafeEditorHref).value,unsafe);
});

test('credit editing round trips the existing bilingual catalog, leaving unrelated source intact',()=>{
  let groups=0;
  for(const {id} of library().filter(x=>x.kind==='posts')){
    const en=record(id);
    for(const row of [en,record('es/'+pageFor(en).split('/').at(-1).slice(0,-5))]){
      for(const [key,group] of Object.entries(row.credits)){
        groups++;
        const {rows,start,end}=group;
        assert.equal(revise(row,{...row.values,credits:{[key]:rows}}),row.source);
        const extra={role:'Art & titles',name:'Ana "Luz" & Zoë'};
        const changed=revise(row,{...row.values,credits:{[key]:[...rows,extra]}});
        const body=changed.slice(row.source.length-row.doc.body.length);
        assert.ok(body.startsWith(row.doc.body.slice(0,start))&&body.endsWith(row.doc.body.slice(end)),id);
        const next=readCredits(body)[key];
        assert.deepEqual(next.rows,[...rows,extra],row.id);
        assert.deepEqual(next.notes,group.notes,row.id);
        assert.deepEqual(next.breaks,group.breaks,row.id);
      }
    }
  }
  assert.ok(groups>=110);
});

test('name-first credits map to the right field in both languages',()=>{
  for(const kind of ['posts','es']){
    const crew=record(kind+'/dust-don-t-settle').credits.crew;
    assert.deepEqual(crew.rows[0],{role:'Director',name:'David Jennings'});
    const cast=record(kind+'/just-hang-on').credits.cast;
    assert.deepEqual(cast.rows[1],{role:'Bria',name:"Tatiana O'Brien"});
  }
});

test('prose and credits can change together, with no HTML, template or protected credit injection',()=>{
  const row=record('posts/red-razor-on-soft-skin');
  assert.equal(row.credits.crew.rows[0].name,'Luca Silver');
  assert.equal(row.credits.crew.rows[2].name,'Mohammad "Mango" Shaikh');
  const values=structuredClone(row.values);
  values.body[0]='Revised intro.';
  values.credits={cast:[{role:'Lead',name:'A & B'}]};
  const source=revise(row,values);
  assert.ok(source.includes('Revised intro.') && source.includes('A &amp; B'));
  assert.ok(!source.includes('Benny Lazar') && source.includes('### Crew') && source.includes('### Festival Selections'));
  assert.ok(source.endsWith(row.source.slice(row.source.indexOf('<section class="film-awards">'))));
  for(const name of ['','<b>x</b>','{{unsafe}}','x\n### Crew','{% include "x" %}']){
    assert.throws(()=>revise(row,{...values,credits:{cast:[{role:'Role',name}]}}));
  }
  const linked=record('posts/reserved');
  assert.throws(()=>revise(linked,{...linked.values,credits:{crew:[]}}));
  assert.throws(()=>revise(row,{...values,credits:{cast:[{note:0}]}}));
  const story=record('news/dead-ballerina-red-razor-las-cruces-2027');
  assert.throws(()=>revise(story,{...story.values,credits:{cast:[]}}));
});

test('protected examples cannot be mistaken for project sections',()=>{
  for(const block of ['<!--\n### Crew\nDirector — Lola\n-->', '<pre>\n### Crew\nEditor — Juan\n</pre>', '```\n### Crew\nExample\n```']){
    assert.deepEqual(readCredits(block),{});
  }
});
