import { renderRegion } from './content-prose.js';
import { applyAwards } from './content-awards.js';
import { applyBodyEdits } from './content-credits.js';
import { fieldLabel } from './content-labels.js';
import { escapeEditorAttribute as esc, markdownToEditorHtml, renderEditorInlineMarkdown } from '../dust-wave-admin-shell/editor-codec.js';

// Public catalog contains only the immutable Git checkout. Overlay the authorized
// user's private changes in memory. The publisher reopens Git and validates again.
export function hostedContent(request,thumb) {
  let catalog,drafts;
  async function refresh(){
    const [response,privateRows]=await Promise.all([
      fetch('/admin/community/content.json',{cache:'no-store'}),request('drafts')
    ]);
    if(!response.ok)throw new Error('Could not load the published content. Refresh and try again.');
    catalog=await response.json();
    drafts=new Map(privateRows.map(row=>[row.id,row]));
  }
  function open(id,create=false){
    const row=catalog.rows[id],draft=drafts.get(id);
    const [kind,slug]=id.split('/');
    const fresh=!row;
    const pending=draft && draft.state!=='discarded' && !(draft.state==='committed'&&draft.digest===row?.sha);
    if(create&&(row||pending||(kind==='posts'&&catalog.rows['es/'+slug])))throw new Error('That filename is already in use.');
    if(fresh&&(!/^(news|members|posts)\/[a-z0-9][a-z0-9_-]{0,124}$|^digests\/diy-digest-[1-9]\d{0,5}$/.test(id)||(!create&&!pending)))throw new Error('Unknown entry.');
    const base=row?.values??(kind==='members'?{slug,column:'left',order:1}:{title:'',body:['']});
    const sha=row?.sha??null;
    return {id,kind,slug,path:'src/'+catalog.roots[kind]+'/'+slug+'.md',inline:[],...row,
      base,sha,fields:catalog.fields[kind],revision:draft?.revision??null,
      values:pending?draft.values:base,stage:pending?draft.state:null,stale:!!pending&&draft.sha!==sha};
  }
  function list(){
    const items=new Map(catalog.items.map(item=>[item.id,{...item}]));
    for(const id of drafts.keys()){
      const row=openIfPresent(id);
      if(!row?.stage)continue;
      const {values,slug,kind,companion}=row;
      if(kind==='es'){
        if(items.has(companion))items.get(companion).draft=true;
      }else items.set(id,{...items.get(id),id,slug,kind,draft:true,
        title:values.title||values.name||slug,img:values.img,date:values.date,column:values.column||'left',order:values.order});
    }
    return {items:[...items.values()],media:[...catalog.media],peaks:catalog.peaks,filmTags:catalog.filmTags};
  }
  function openIfPresent(id){
    if(!catalog.rows[id]&&drafts.get(id)?.state==='discarded')return null;
    return open(id);
  }
  // The sandbox has no login cookies. Read staged images from the signed-in
  // parent and pass only the image bytes to the isolated preview.
  async function previewImages(html,assets={}){
    // The private preview has no Eleventy. Use the original for literal site image paths.
    html=html.replace(/src="\{\{\s*'(\/img\/[\w./-]+\.(?:jpe?g|png))'\s*\|\s*toWebp\s*\}\}"/g,'src="$1"');
    const images=new Map();
    for(const [,path] of html.matchAll(/\bsrc=["'](\/img\/[^"'<>]+)["']/g)){
      const file=assets[path]||path;
      if(images.has(path)||!/^\/img\/content\/[a-f0-9]{64}\.(jpeg|png|webp)$/.test(file)||catalog.media.includes(file))continue;
      const response=await fetch(thumb(file),{mode:'same-origin',cache:'no-store'});
      if(!response.ok||!/^image\/(png|jpeg|webp)$/.test(response.headers.get('Content-Type')))throw new Error('Could not preview the image.');
      const blob=await response.blob();
      const data=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(blob);
      });
      images.set(path,data);
    }
    return html.replace(/(\bsrc=["'])(\/img\/[^"'<>]+)(["'])/g,(tag,open,path,close)=>images.has(path)?open+images.get(path)+close:tag);
  }
  async function preview({id,values},url){
    if(!url&&!catalog.rows[id]&&id.startsWith('posts/')){
      const {es,...en}=values;
      const path='/project/'+id.split('/')[1]+'.html';
      const english=await preview({id,values:en},path);
      const spanish=await preview({id,values:{...es,img:en.img,date:en.date}},'/es'+path);
      return {...english,es:spanish};
    }
    const row=catalog.rows[id];
    let source=values.issue??row?.source??values.body?.[0]??'';
    const edits=[];
    if(values.body&&row){
      for(let i=values.body.length-1;i>=0;i--){
        if(values.body[i]===row.values.body[i])continue;
        const [start,end]=row.regions[i];
        const region={inline:row.inline.includes(i),html:row.layout?.html.includes(i)};
        edits.push([start,end,renderRegion(values.body[i],region,renderEditorInlineMarkdown,markdownToEditorHtml)]);
      }
    }
    const isSpanish=id.startsWith('es/')||url?.startsWith('/es/project/');
    const projectLanguage=isSpanish?'es':id.startsWith('posts/')?'en':undefined;
    source=applyBodyEdits(source,edits,row?.credits,values.credits,projectLanguage);
    source=applyAwards(source,values.awards,projectLanguage);
    const at=where=>(values.blocks||[]).filter(b=>b.position===where).map(b=>b.text);
    const {html}=await request('render',{projectLanguage,source:[...at('start'),source,...at('end')].join('\n\n')});
    const cover=values.img?`<img style="width:100%" src="${esc(values.img)}" alt="">`:'';
    const title=esc(values.title||values.name||'');
    const lang=document.documentElement.lang==='es';
    const label=key=>fieldLabel(catalog.fields[id.split('/')[0]].find(f=>f.name===key)||{label:key},lang);
    const changes=Object.entries(values).filter(([k,v])=>!['issue','blocks','body','assets','credits','awards'].includes(k)&&
      JSON.stringify(v)!==JSON.stringify(row?.values[k])).map(([key,v])=>`<p><strong>${esc(label(key))}</strong> · ${esc(String(typeof v==='object'?JSON.stringify(v):v))}</p>`).join('');
    const content=await previewImages(cover+changes+html,values.assets);
    return {url:url||row?.url||id,feed:[],html:`<!doctype html><html><head><link rel="stylesheet" href="/css/theme.min.css"><style>main{max-width:52rem;margin:auto;padding:5%}img,iframe{max-width:100%}article{overflow-wrap:anywhere}</style></head><body><main class="site-main"><article><h1>${title}</h1>${content}</article></main></body></html>`};
  }
  return async (path,input)=>{
    if(path==='library'){await refresh();return list();}
    if(path.startsWith('record?')){
      const params=new URLSearchParams(path.split('?')[1]);
      return open(params.get('id'),params.has('create'));
    }
    if(path==='import')return request(path,input);
    if(path==='preview')return preview(input);
    const {id,sha,revision,values,key}=input;
    const result=await request('record',{id,sha,revision,op:path==='authorize-preview'?'preview':path,data:path==='save'?values:undefined,key});
    if(path!=='save')return result;
    drafts.set(id,{id,sha,revision:result.revision,state:'draft',values});
    return open(id);
  };
}
