import { proseRegions } from '../../shared/dust-wave-platform/packages/admin-shell/src/editor-source.js';
import { creditTitles } from '../../workers/community/src/content-credits.js';
import { markdown } from '../../workers/community/src/markdown.js';

// Only project sections with known headings are credits. Other headings,
// galleries, custom embeds and surrounding prose remain outside the patch.
const headings={
  crew:[...creditTitles.crew,'Cast & Crew','Host Segments Crew'],
  cast:[...creditTitles.cast,'Cast in order of appearance','Reparto por orden de aparición'],
  thanks:[...creditTitles.thanks,'Agradecimientos especiales']
};
const decode=text=>markdown.utils.unescapeAll(text).trim();
function credit(line,key,reversed){
  const pair=line.match(/^<span>(.*?)<\/span>(?: (?:— )?<span>(.*?)<\/span>)?$/);
  if(pair)return {role:pair[2]?decode(pair[1]):'',name:decode(pair[2]||pair[1])};
  if(/[<>\[*`]/.test(line))return null;
  const text=decode(line);
  if(key!=='thanks'){
    const split=text.match(/^(.+?)(?:\s+(?:--?|—|–)\s+|:\s+)(.+)$/);
    if(split)return reversed?{role:split[2],name:split[1]}:{role:split[1],name:split[2]};
    const actor=key==='cast'&&text.match(/^(.+?) (?:as|como) (.+)$/);
    if(actor)return {role:actor[2],name:actor[1]};
    const by=text.match(/^(.+?\s(?:by|por)|Featuring|Presentando|(?:Música(?: original| adicional)?|Historia|Cinematografía|Fotografía) de)\s+(.+)$/i);
    if(by)return {role:by[1],name:by[2]};
  }
  return {role:'',name:text};
}

export function readCredits(body,regions=[]){
  const groups={};
  const title=/^(?:#{1,6} +(.+)|<h[1-6]>(.+)<\/h[1-6]>)[ \t]*\r?$/gm;
  const titles=[...body.matchAll(title)];
  if(!titles.length)return groups;
  // Reuse the source scanner to exclude headings inside comments, code and embeds.
  const visible=new Set(proseRegions(body.replace(title,m=>'x'.repeat(m.length))).map(r=>r.start));
  for(const [i,m] of titles.entries()){
    const heading=decode(m[1]||m[2]);
    const key=Object.keys(headings).find(k=>headings[k].includes(heading));
    if(!key||groups[key]||!visible.has(m.index))continue;
    const start=m.index,from=start+m[0].length;
    const rest=body.slice(from,titles[i+1]?.index);
    const normalized=rest.match(/^\s*<p class="project-credits">[\s\S]*?<\/p>/);
    const block=normalized?.[0]??rest.split(/^(?=<\/?div\b|<!--|<h[1-6]\b|<figure\b|<iframe\b|<section\b|{%)/im)[0].trimEnd();
    if(!block.trim()||/\{[{%#]|<(?!\/?(?:p|br|a|em|strong|span)\b)/i.test(block))continue;
    const end=from+block.length,rows=[],notes=[],breaks=[];
    // Some legacy lists lead with the performer or crew member.
    const reversed=key==='crew'&&/^\s*(?:<p>)?[^<\n]+ - Director(?:<|\r?\n)/.test(block)||
      key==='cast'&&/(\*\*Lead Cast\*\*|<strong>(?:Lead Cast|Elenco principal)<\/strong>)/.test(block);
    let gap=false;
    for(const raw of block.split(/\r?\n/)){
      const line=raw.trim().replace(/^<p(?: class="project-credits")?>|<\/p>$/g,'').replace(/(?:<\/?br\s*\/?>)+$/i,'').trim();
      if(!line){gap=true;continue;}
      if(rows.length&&gap)breaks.push(rows.length);
      gap=/<\/?br\s*\/?><\/?br\s*\/?>$/i.test(raw);
      const item=credit(line,key,reversed);
      if(item)rows.push(item);
      else{
        // Preserve custom links, music licenses and department subheadings.
        // The browser receives an index, never authority to supply their HTML.
        const html=normalized||m[2]?line:markdown.renderInline(line);
        rows.push({note:notes.length});
        notes.push(html);
      }
    }
    const indices=regions.flatMap((r,n)=>r.start>=start&&r.start<end?[n]:[]);
    if(rows.length)groups[key]={heading,start,end,indices,rows,notes,breaks};
  }
  return groups;
}
