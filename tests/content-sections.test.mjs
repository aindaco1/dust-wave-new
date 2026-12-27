import {test} from 'node:test';
import assert from 'node:assert/strict';
import {library,record,revise,pageFor} from '../scripts/content/review.mjs';
import {bodySections} from '../scripts/content/sections.mjs';

test('only safe, unprotected headings, quotes and flat lists become editable',()=>{
  const body=['<!--','### Hidden','-->','~~~','## Code','~~~','<script>','## Script','</script>',
    '# Title','### A heading','','* One','* Two','','> First','>','> Second','','<h3>News</h3>',
    '<h4><a href="/fest">Festival</a></h4>','<h3><img src="/x"></h3>','<h3>{{ variable }}</h3>'].join('\r\n');
  const regions=[];
  bodySections(body,regions);
  assert.deepEqual(regions.map(r=>r.text),['### A heading','* One\n* Two','> First\n>\n> Second','### News','#### [Festival](/fest)']);
});

test('old paragraph arrays and current drafts preserve exact source in both languages',()=>{
  let checked=0;
  for(const item of library().filter(x=>['news','posts','digests'].includes(x.kind))){
    const en=record(item.id);
    for(const row of [en,...(en.kind==='posts'?[record('es/'+pageFor(en).split('/').at(-1).slice(0,-5))]:[])]){
      const {values,layout,source}=row;
      assert.equal(revise(row,values),source,row.id);
      assert.equal(revise(row,{...values,body:values.body.slice(0,layout.original)}),source,row.id);
      const ids=layout.runs.flat();
      assert.deepEqual([...ids].sort((a,b)=>a-b),values.body.map((_,i)=>i),row.id);
      for(let i=1;i<ids.length;i++)assert.ok(row.regions[ids[i-1]].end<=row.regions[ids[i]].start,row.id);
      checked++;
    }
  }
  assert.ok(checked>=140);
});

test('headings, linked subheads and lists can change without rewriting credits, links or artwork',()=>{
  for(const kind of ['posts','es']){
    const row=record(kind+'/dead-ballerina'),values=structuredClone(row.values);
    const index=values.body.findIndex(line=>line.startsWith('#### [')&&line.includes('lascruces'));
    assert.ok(index>=0);
    assert.ok(values.body.some(line=>line.startsWith('### ')));
    assert.ok(values.body.some(line=>/^[-*] /.test(line)));
    assert.ok(!values.body.some(line=>/^### (Crew|Equipo)$/.test(line)));
    values.body[index]=values.body[index].replace(/\[.*?\]/,'[Las Cruces]');
    const next=revise(row,values);
    assert.equal(next,row.source.replace(kind==='posts'?'2027 Las Cruces International Film Festival':'Las Cruces International Film Festival 2027','Las Cruces'));
  }
});

test('headings in a generated Digest keep grids, and headings with ids retain the original anchor',()=>{
  const issue=record('digests/diy-digest-15'),project=record('posts/big-sword');
  for(const [row,heading] of [[issue,'## Articles'],[project,"We're pitching at Fantastic Fest!"]]){
    const values=structuredClone(row.values),index=values.body.indexOf(heading);
    assert.ok(index>=0);
    values.body[index]+=' Updated';
    assert.equal(revise(row,values),row.source.replace(heading,heading+' Updated'));
  }
});

test('block quotes permit only a leading marker and retain prose restrictions',()=>{
  const row=record('news/big-sword-fantastic-pitches-finalist'),values=structuredClone(row.values);
  const i=values.body.findIndex(s=>s.startsWith('> '));
  assert.ok(i>=0);
  values.body[i]='> Opening\n>\n> **Author**';
  assert.ok(revise(row,values).includes(values.body[i]));
  for(const text of ['> <script>','> {% include "x" %}','> [x](javascript:alert)','> ---','>> invalid']){
    values.body[i]=text;
    assert.throws(()=>revise(row,values));
  }
});

test('numbered and legacy HTML lists reopen as one editable block per list',()=>{
  const regions=[];
  bodySections('1. First\n2. Second\n\n<ol><li>One</li><li>Two</li></ol>\n<ul>\n<li>A\n\n</li>\n</ul>',regions);
  assert.deepEqual(regions.map(x=>x.text),['1. First\n2. Second','1. One\n2. Two','- A']);
});

test('festival details stay editable without changing artwork or the adjacent credits',()=>{
  for(const kind of ['posts','es']){
    const row=record(kind+'/long-night'),values=structuredClone(row.values);
    const events=values.body.filter(s=>s.startsWith('#### '));
    assert.equal(events.length,2);
    assert.match(events[1],/alpineiff\.com/);
    const index=values.body.findIndex(s=>s.includes('LGBTQ+'));
    assert.ok(index>=0);
    assert.equal(values.body[index].split('\n').length,2);
    values.body[index]=values.body[index].replace('LGBTQ+','Updated');
    assert.equal(revise(row,values),row.source.replace('LGBTQ+','Updated'));
  }
});
