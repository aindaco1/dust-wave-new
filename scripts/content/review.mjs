import { contentSlug } from '../../workers/community/src/content-name.js';
import { videoMatches } from '../../workers/community/src/content-media.js';
import { resolveVideoLink } from '../../shared/dust-wave-platform/packages/admin-shell/src/video-field.js';
import { filmPages } from '../../workers/community/src/film.js';
import { renderRegion } from '../../src/js/community/content-prose.js';
import { bodySections } from './sections.mjs';
import { readCredits } from './credits.mjs';
import { applyAwards, festivals } from '../../workers/community/src/content-awards.js';
import { applyBodyEdits } from '../../workers/community/src/content-credits.js';
import { checkBlock, checkProse, markdown } from '../../workers/community/src/blocks.js';
import { digestId } from '../../workers/community/src/import-digest.js';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import * as yaml from 'yaml';
import { markdownToEditorHtml, renderEditorInlineMarkdown } from '../../shared/dust-wave-platform/packages/admin-shell/src/editor-codec.js';
import { openFrontmatter, proseRegions } from '../../shared/dust-wave-platform/packages/admin-shell/src/editor-source.js';

export const roots = {members:'members',news:'news',posts:'posts',es:'es/project',digests:'news/digests'};
const read = path => readFileSync(path,'utf8');
export const taxonomyPath='src/_data/projectTaxonomy.json';
const taxonomy=()=>JSON.parse(read(taxonomyPath));
export const filmTags=()=>({...taxonomy().tagLabels,
  released:{en:'Released (status)',es:'Estrenada (estado)'},'coming-soon':{en:'Coming soon (status)',es:'Próximamente (estado)'}});
const hash = text => createHash('sha256').update(text).digest('hex');
export function check(ok,message='Check the highlighted entry.',status=422) {
  if (!ok) throw Object.assign(new Error(message),{status});
}
// One field list for editing and publishing. Storage and privileges never come from the schema.
const schema = yaml.parse(read('scripts/content/collections.yml')).content;
export const fields = Object.fromEntries(Object.keys(roots).map(kind=>[kind,
  schema.find(c=>c.path==='src/'+roots[kind==='es'?'posts':kind]).fields
    .filter(f=>f.name!=='body' && !(kind==='es' && ['directors','tags'].includes(f.name)))]));
const names = kind => readdirSync('src/'+roots[kind]).filter(n=>n.endsWith('.md')).map(n=>n.slice(0,-3));

export function pageFor({kind,values,slug}) {
  if (kind==='es') return '/es/project/'+slug+'.html';
  if (kind==='members') return '/about.html';
  return (kind==='posts'?'/project/':'/')+contentSlug(values.title)+'.html';
}
export function record(id,allowNew=false) {
  check(typeof id==='string' && /^(members|news|posts|es|digests)\/[a-z0-9][a-z0-9_-]{0,125}$/.test(id),'Unknown entry.',404);
  const [kind,slug]=id.split('/');
  const path='src/'+roots[kind]+'/'+slug+'.md';
  const present=existsSync(path);
  if(!present && allowNew && kind==='posts'){
    const data=taxonomy();
    check(/^[a-z0-9][a-z0-9-]{0,124}$/.test(slug) && !(slug in data.projects) &&
      !Object.values(data.localizedSlugs.en).includes(slug) && !existsSync('src/es/project/'+slug+'.md'),
      'That film address is already in use.',409);
  }
  check(present || (allowNew && (['members','news','posts'].includes(kind)||/^digests\/diy-digest-[1-9]\d{0,5}$/.test(id))),'This entry must be created in source.',404);
  const source=present?read(path):kind==='members'?'---\nslug: '+slug+'\ncolumn: left\norder: 1\n---\n':'---\ntitle: ""\n---\n';
  const doc=openFrontmatter(source,yaml);
  const values={};
  for (const {name} of fields[kind]) if (Object.hasOwn(doc.data,name)) values[name]=doc.data[name];
  // Only unwrap a single, plain HTML paragraph on its own line. Keep tag attributes and
  // the offsets of protected code, embeds and comments intact for the shared scanner.
  const plain=doc.body.replace(/^([ \t]*<p\b[^>\r\n]*>)([^<>\r\n]+)(<\/p>[ \t]*)$/gim,
    (_,start,text,end)=>' '.repeat(start.length)+text+' '.repeat(end.length));
  // Numbered lists use a single section, like bullets. Keep offsets unchanged.
  const prose=kind==='digests'?plain:plain.replace(/^\d+[.)] /gm,match=>'-'.padEnd(match.length));
  const regions=proseRegions(prose).filter(r=>!/^\[[^\]]+\]:/.test(r.text));
  for (const region of regions) region.inline=/<p\b[^>\r\n]*>\s*$/i.test(doc.body.slice(0,region.start));
  if (kind!=='members' && !doc.body.trim()) regions.push({start:0,end:0,text:''});
  const credits=['posts','es'].includes(kind)?readCredits(doc.body,regions):undefined;
  const layout=bodySections(doc.body,regions,credits,kind);
  if(kind!=='members')values.body=regions.map(r=>r.text);
  const env={};
  if(/^ {0,3}\[[^\]]+\]:/m.test(doc.body))markdown.parse(doc.body,env);
  const references=env.references&&Object.fromEntries(Object.entries(env.references).map(([key,ref])=>[key,ref.href]));
  return {id,kind,slug,path,credits,references,sha:present?hash(source):null,source,values,doc,regions,layout};
}

function validate(field,value,old,staged) {
  if (same(value,old)) return;
  const {name,type,options}=field;
  const message='Check '+field.label+'.';
  if (field.list || options?.multiple) {
    check(Array.isArray(value) && value.length<=150,message);
    const single={...field,list:false,options:{...options,multiple:false}};
    for (const [i,item] of value.entries()) validate(single,item,old?.[i],staged);
    return;
  }
  if (type==='object') {
    check(value && typeof value==='object' && !Array.isArray(value),message);
    if (name==='projectVideos' && (value.type!==old?.type || value.id!==old?.id)) {
      check(typeof value.id==='string' && resolveVideoLink(value.type,value.id)?.id===value.id,'Check the video provider and ID.');
    }
    for (const child of field.fields.filter(c=>c.required)) check(String(value[child.name]??'').trim(),child.label+' is required.');
    for (const [key,v] of Object.entries(value)) {
      if (same(v,old?.[key])) continue;
      const child=field.fields.find(f=>f.name===key);
      check(child,message);
      validate(child,v,old?.[key],staged);
    }
    return;
  }
  if (type==='boolean') return check(typeof value==='boolean',message);
  if (type==='number') return check((!field.required && value===null) || Number.isSafeInteger(value) && value>=1 && value<=100000,message);
  check(typeof value==='string' && value.length<=5000 && !/[<>"\x00]|\{[%{#]/.test(value),message);
  if (!value && !field.required) return;
  if (type==='select') check(options.values.some(v=>(v.value??v)===value),message);
  if (name==='website') check(/^https:\/\/[^\s\\]+$/.test(value)&&URL.canParse(value),message);
  if (name==='instagram') check(/^[\w.]{1,30}$/.test(value),message);
  if (type==='date') {
    const day=value.slice(0,10);
    check(/^\d{4}-\d\d-\d\d(?:T[\d:.+Z-]+)?$/.test(value) && Number.isFinite(Date.parse(value)) &&
      new Date(day).toISOString().startsWith(day),message);
  }
  if (type==='image' || type==='file') {
    const valid=type==='image'?/\.(?:png|jpe?g|webp|gif|avif)$/i.test(value):videoMatches(name,value);
    check(/^\/img\/[\w./ -]+$/.test(value) && !value.includes('..') && valid && (existsSync('src'+value) || staged.has(value)),message);
  }
}

export function revise(row,values,staged=new Set(),partial=false) {
  const {kind,regions,doc}=row;
  check(values && typeof values==='object' && !Array.isArray(values));
  const changes={};
  for (const [key,value] of Object.entries(values)) {
    if (key==='awards') {
      check(kind==='posts'||kind==='es','Festival results belong to project pages.');
      continue;
    }
    if (key==='credits') {
      check(kind==='posts'||kind==='es','Credits belong to project pages.');
      continue;
    }
    if (['body','issue','blocks','assets'].includes(key)) continue;
    const field=fields[kind].find(f=>f.name===key);
    check(field && (key!=='slug'||value===row.slug),'Protected metadata.');
    if (same(value,row.values[key])) continue;
    validate(field,value,row.values[key],staged);
    changes[key]=value;
  }
  for (const f of fields[kind].filter(f=>f.required)) {
    if (!partial && (!row.sha || f.name in changes)) check(String(values[f.name]??'').trim(),f.label+' is required.');
  }
  if (changes.tags && kind==='posts') {
    check(!changes.tags.includes('released')||!changes.tags.includes('coming-soon'),'Choose either Released or Coming soon.');
  }
  let body=doc.body;
  const assets=new Set();
  if ('issue' in values || (!row.sha && kind==='digests')) {
    check(kind==='digests' && digestId(values.title)===row.id && !('body' in values),'Check the Digest issue number.');
    checkBlock(values.issue,assets);
    body=values.issue;
  } else if ('body' in values || 'credits' in values) {
    const edits=[];
    check(Array.isArray(values.body)&&[row.layout.original,regions.length].includes(values.body.length),'Keep protected sections in place.');
    for(let n=values.body.length-1;n>=0;n--) {
      const {start,end,text}=regions[n],value=values.body[n];
      if(value===text)continue;
      checkProse(value);
      edits.push([start,end,renderRegion(value,regions[n],renderEditorInlineMarkdown,markdownToEditorHtml)]);
    }
    body=applyBodyEdits(body,edits,row.credits,values.credits,kind);
  }
  body=applyAwards(body,values.awards,kind,assets);
  if ('blocks' in values) {
    check(kind!=='members' && Array.isArray(values.blocks) && values.blocks.length<=20);
    const at={start:[],end:[]};
    for (const {position,text} of values.blocks) {
      check(Object.hasOwn(at,position),'Choose a block position.');
      checkBlock(text,assets);
      at[position].push(text);
    }
    if(at.start.length)body=at.start.join('\n\n')+'\n\n'+body;
    if(at.end.length)body+='\n\n'+at.end.join('\n\n')+'\n';
  }
  for(const path of assets)check(existsSync('src'+path)||staged.has(path),'Missing media — '+path);
  return doc.patch(changes,body);
}

// Preview and release use the same file plan. The client never supplies target files,
// locale links or taxonomy keys. Existing edits still patch only their original file.
export function documents(row,values,staged,partial=false){
  if(row.kind!=='posts' || row.sha)return new Map([[row.path,revise(row,values,staged)]]);
  const {en,es}=filmPages(row.id,values,!partial);
  const labels=filmTags();
  if(en.tags)check(Array.isArray(en.tags)&&en.tags.every(tag=>typeof tag==='string'&&Object.hasOwn(labels,tag)),'Choose tags from the film archive.');
  const route=pageFor({...row,values:en});
  const translated=pageFor({kind:'es',slug:row.slug});
  function generate(kind,fields,metadata={}){
    const source=revise({...row,kind},fields,staged,partial);
    const {data,body}=openFrontmatter(source,yaml);
    const header=yaml.stringify({...data,...metadata},{lineWidth:0});
    return '---\n'+header+'---\n\n'+body.trim()+'\n';
  }
  const original=generate('posts',en);
  const spanish=generate('es',es,{
    layout:'layouts/post.njk',navbar:'navbar1',footer:'footer1',language:'es',isProject:true,
    localizedPaths:{en:route,es:translated},permalink:translated,tags:['localized-project']
  });
  // Keep the hand-formatted bilingual labels and historical URL aliases byte-identical.
  const source=read(taxonomyPath),data=JSON.parse(source);
  const projects={...data.projects,[row.slug]:'film'};
  const items=yaml.parseDocument(source).get('projects',true).items;
  const next=items.find(item=>item.key.value>row.slug);
  const index=next?next.key.range[0]:items.at(-1).value.range[1];
  const entry=JSON.stringify(row.slug)+': "film"';
  const updated=source.slice(0,index)+(next?entry+',\n    ':',\n    '+entry)+source.slice(index);
  check(same(JSON.parse(updated),{...data,projects}),'Check the project taxonomy format.');
  return new Map([[row.path,original],['src/es/project/'+row.slug+'.md',spanish],[taxonomyPath,updated]]);
}

// Five canonical filenames differ from their public slugs. Pair by the public path.
const pairs=new Map();
for (const slug of names('posts')) {
  const original=record('posts/'+slug);
  const key=pageFor(original).split('/').at(-1).slice(0,-5);
  if(!existsSync('src/es/project/'+key+'.md')) continue;
  const translated=record('es/'+key);
  check(translated.doc.data.localizedPaths.en===pageFor(original) && translated.doc.data.permalink===pageFor(translated),'Project links need review.');
  pairs.set(original.id,translated.id);
  pairs.set(translated.id,original.id);
}
export const card=({id,kind,slug,values,revision})=>({id,kind,slug,draft:!!revision,
  title:values.title||values.name||slug,img:values.img,date:values.date,column:values.column,order:values.order,
  translated:pairs.has(id)});
export function library() {
  return ['members','news','posts','digests'].flatMap(kind=>names(kind).map(slug=>card(record(kind+'/'+slug))));
}

export function store(directory,staged=new Set()) {
  mkdirSync(directory,{recursive:true,mode:0o700});
  const file=id=>join(directory,hash(id)+'.json');
  const load=id=>existsSync(file(id))?JSON.parse(read(file(id))):{};
  function open(id,create=false) {
    const saved=load(id);
    const row=record(id,create||!!saved.values);
    const {kind,slug,path,sha,values}=row;
    if (create) check(!sha && !saved.values,'This filename is already in use.',409);
    return {id,kind,slug,path,sha,values:saved.values??values,base:values,revision:saved.revision??null,stage:saved.values?'draft':null,
      credits:row.credits,festivals:row.credits?festivals(row.doc.body):undefined,references:row.references,layout:row.layout,
      captions:row.regions.map(r=>{
        if(kind!=='digests')return '';
        const caption=row.doc.body.slice(0,r.start).split('<div class="caption">').at(-1);
        return caption.includes('</div>')?'':caption.match(/<strong>.*?>_?([^<>]+?)_?<\/a>/)?.[1]||'';
      }),
      inline:row.regions.flatMap((r,i)=>r.inline?[i]:[]),stale:!!saved.values && saved.sha!==sha,fields:fields[kind],url:sha?pageFor(row):null,
      companion:pairs.get(id)??null};
  }
  function write(input,discard=false) {
    const {id,sha,revision,values}=input;
    const row=record(id,true),prior=load(id);
    check(row.sha===sha && (prior.revision??null)===revision && (discard||!prior.values||prior.sha===sha),
      'This entry changed. Reopen it before saving.',409);
    if(!discard){
      const available=new Set(staged.keys());
      for(const [path,image] of Object.entries(values.assets||{})){
        check(staged.has(image),'Missing upload.');
        available.add(path);
      }
      documents(row,values,available,true);
    }
    const saved={id,sha,revision:randomUUID(),values:discard||same(values,row.values)?null:values};
    const temp=file(id)+'.tmp';
    writeFileSync(temp,JSON.stringify(saved),{mode:0o600});
    renameSync(temp,file(id));
    return discard&&!row.sha?null:open(id);
  }
  function list(){
    const rows=new Map(library().map(item=>[item.id,item]));
    for (const name of readdirSync(directory).filter(n=>/^[a-f0-9]{64}\.json$/.test(n))) {
      const {id,values}=JSON.parse(read(join(directory,name)));
      if(!values)continue;
      const item=card(open(id));
      if(item.kind==='es')rows.get(pairs.get(id)).draft=true;
      else rows.set(id,item);
    }
    return Array.from(rows.values());
  }
  return {open,save:input=>write(input),discard:input=>write(input,true),list};
}
