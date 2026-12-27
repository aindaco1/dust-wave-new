import {proseRegions} from '../../shared/dust-wave-platform/packages/admin-shell/src/editor-source.js';
import {isSafeEditorHref} from '../../shared/dust-wave-platform/packages/admin-shell/src/editor-codec.js';
import {markdown} from '../../workers/community/src/blocks.js';

// Only the small HTML subset the Markdown editor can reproduce. Other attributes,
// complex layouts and media stay in the original source, outside editable ranges.
function inlineText(html){
  const text=html.replace(/<a href="([^"<>\s]+)">(.*?)<\/a>/gi,(tag,href,label)=>
    isSafeEditorHref(href)?'['+label+']('+href+')':tag)
    .replace(/<strong>(.*?)<\/strong>/gi,'**$1**').replace(/<em>(.*?)<\/em>/gi,'*$1*');
  const decoded=markdown.utils.unescapeAll(text);
  if(!/[<>]|\{[{%#]/.test(decoded))return decoded;
}

function section(raw){
  const line=raw.replaceAll('\r\n','\n');
  const tag=line.match(/^<(h[2-4]|p)( id="[\w-]+")?>(.+)<\/\1>$/i);
  if(tag){
    const text=inlineText(tag[3]);
    if(!text)return;
    if(tag[2])return {text,inline:true,level:Number(tag[1][1])||0,offset:line.indexOf('>')+1,length:tag[3].length};
    return {text:tag[1]==='p'?text:'#'.repeat(tag[1][1])+' '+text,html:true};
  }
  if(/^<[ou]l>/.test(line)){
    const items=[];
    const rest=line.slice(4,-5).replace(/<li>(.*?)\s*<\/li>/g,(_,item)=>{
      items.push(inlineText(item));
      return '';
    });
    if(rest.trim()||!items.length||!items.every(Boolean))return;
    const ordered=line.startsWith('<ol>');
    return {text:items.map((item,i)=>(ordered?(i+1)+'. ':'- ')+item).join('\n'),html:true};
  }
  if(!/[<>]|!\[|\{[{%#]/.test(line.replace(/^> ?/gm,'')))return {text:line};
}

// Append newly supported blocks so saved drafts keep their original paragraph
// indices. Only adjacent Markdown blocks can move past each other.
export function bodySections(body,regions,groups={},kind){
  const original=regions.length;
  const layout={original,runs:[],html:[],levels:{}};
  const digest=kind==='digests';
  if(kind!=='members'){
    const pattern=/^<[ou]l>[\s\S]*?<\/[ou]l>|^<(?:h[2-4]|p)\b.+<\/(?:h[2-4]|p)>$|^#{2,4}[ \t]+.+$|^[-*] .+(?:\r?\n[-*] .+)*|^\d+[.)] .+(?:\r?\n\d+[.)] .+)*|^> .+(?:\r?\n>(?: .*)?)*/gm;
    const candidates=[];
    // Run the same comment, template and embed exclusions as plain prose.
    const masked=body.replace(/^~{3,}[^\n]*\n[\s\S]*?(?:^~{3,}[ \t]*$|(?![\s\S]))/gm,s=>'#'.repeat(s.length))
      .replace(pattern,(raw,start)=>{
        // Generated Digest grids and captions are managed by the importer.
        if(digest&&!raw.startsWith('#'))return raw;
        const block=section(raw);
        if(!block)return raw;
        candidates.push({start,end:start+raw.length,block});
        return 'x'.repeat(raw.length);
      });
    const allowed=new Set(proseRegions(masked).map(r=>r.start));
    const reserved=[...regions,...Object.values(groups)];
    for(const {start,end,block} of candidates){
      if(!allowed.has(start)||reserved.some(r=>start<r.end&&end>r.start))continue;
      const {offset=0,length=end-start,...data}=block;
      if(data.html)layout.html.push(regions.length);
      if(data.level)layout.levels[regions.length]=data.level;
      regions.push({start:start+offset,end:start+offset+length,...data});
    }
  }
  let previous;
  for(const i of regions.map((_,i)=>i).sort((a,b)=>regions[a].start-regions[b].start)){
    const r=regions[i];
    if(digest||!previous||r.inline||previous.inline||r.html||previous.html||
      !/^\s*\n\s*\n\s*$/.test(body.slice(previous.end,r.start)))layout.runs.push([]);
    layout.runs.at(-1).push(i);
    previous=r;
  }
  return layout;
}
