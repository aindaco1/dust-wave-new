// Draft additions only. On publication these become ordinary headings, lists
// and protected figures in the same Markdown as the existing film program.
const titles={
  award:['Awards','Premios'],selection:['Festival Selections','Selecciones en festivales'],
  nomination:['Nominations','Nominaciones'],
  'award selection':['Awards & Festival Selections','Premios y selecciones en festivales'],
  'award nomination':['Awards & Nominations','Premios y nominaciones'],
  'nomination selection':['Nominations & Festival Selections','Nominaciones y selecciones en festivales'],
  'award nomination selection':['Awards, Nominations & Festival Selections','Premios, nominaciones y selecciones en festivales']
};
function check(ok,message='Check the festival and its results.'){
  if(!ok)throw Object.assign(new Error(message),{status:422});
}
const text=(s,max)=>typeof s==='string'&&s.length<=max&&!/[<>\x00-\x1f{}]/.test(s);
const keys=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
export function checkAwards(rows,assets){
  if(rows===undefined)return;
  check(Array.isArray(rows)&&rows.length<=30);
  for(const row of rows){
    check(keys(row,['target','festival','year','url','results','image','alt']));
    const {target='',festival='',year='',url='',results,image='',alt=''}=row;
    check(typeof target==='string');
    if(target){
      check(/^\d{1,3}$/.test(target) && !festival&&!year&&!url);
    }else{
      check(text(festival,180)&&festival.trim()&&!/[\[\]\\]/.test(festival));
      check(typeof year==='string'&&/^[12]\d{3}$/.test(year),'Enter a four-digit festival year.');
      check(text(url,1500)&&(!url||(/^https:\/\/[^\s\\"']+$/i.test(url)&&URL.canParse(url)&&!new URL(url).username)),
        'Use an HTTPS festival link.');
    }
    check(Array.isArray(results)&&results.length&&results.length<=30);
    for(const item of results){
      check(keys(item,['type','detail'])&&['award','selection','nomination'].includes(item.type));
      const detail=item.detail===undefined?'':item.detail;
      check(text(detail,250)&&(item.type==='selection'||detail.trim()));
    }
    check(text(image,500)&&text(alt,500));
    if(image){
      check(/^\/img\/[\w./ -]+\.(png|jpe?g|webp|avif|gif)$/i.test(image)&&!image.includes('..'));
      check(alt.trim(),'Describe the award image.');
      assets?.add(image);
    }
  }
}

// Only read the exact section boundaries that the film pages own. Keep
// authored links, announcements and images opaque when inserting a result.
const marker='<section class="film-awards">';
function program(body){
  const start=body.indexOf(marker);
  if(start<0)return;
  const blocks=[],source=body.slice(start);
  const heading=source.slice(marker.length).match(/^\s*### ([^\r\n]+)/);
  if(!heading)return;
  for(const m of source.matchAll(/^<section>\s*\n([\s\S]*?)\n<\/section>$|^<\/section>$/gm)){
    if(!m[1])return {afterTitle:start+marker.length+heading[0].length,heading:heading[1],blocks};
    const title=m[1].match(/^#### (.+)$/m)?.[1];
    blocks.push({start:start+m.index,end:start+m.index+m[0].length,
      label:title?.replace(/^\[(.+)\]\(.+\)$/,'$1').replaceAll('&amp;','&')||String(blocks.length+1),source:m[0]});
  }
}
export const festivals=body=>program(body)?.blocks.map(b=>b.label)??[];

const plain=s=>s.trim().replaceAll('&','&amp;').replace(/([\\*_\[\]`~])/g,'\\$1');
function result({type,detail=''},es){
  const label=plain(detail);
  if(type==='award')return '* **'+label+'**';
  if(type==='nomination')return '* '+(es?'Nominación a ':'Nominated for ')+label;
  return '* '+(es?'Selección oficial':'Official Selection')+(label?' — '+label:'');
}
function addResults(block,row,es){
  const lines=row.results.map(item=>result(item,es)).join('\n');
  const end=block.includes('\n</div>')?'\n</div>':'\n</section>';
  const pos=block.indexOf(end);
  check(pos>0);
  const copy=block.slice(0,pos).trimEnd();
  const gap=/^[-*] [^\n]+$/.test(copy.split('\n').at(-1))?'\n':'\n\n';
  block=copy+gap+lines+'\n'+block.slice(pos);
  if(!row.image)return block;
  const {image,alt}=row;
  const src=/^[\w./-]+\.(?:png|jpe?g)$/i.test(image)?"{{ '"+image+"' | toWebp }}":image;
  const img='  <a href="'+image+'"><img src="'+src+'" alt="'+alt.trim().replaceAll('&','&amp;').replaceAll('"','&quot;')+'" loading="lazy" decoding="async"></a>\n';
  if(block.includes('</figure>'))return block.replace('</figure>',()=>img+'</figure>');
  return block.replace('<section>','<section>\n<div>').replace('</section>',()=>'</div>\n<figure>\n'+img+'</figure>\n</section>');
}

export function applyAwards(body,rows,language,assets){
  checkAwards(rows,assets);
  if(!rows?.length)return body;
  const existing=program(body),es=language==='es';
  check(existing||!body.includes(marker),'Check the festival section in Body.');
  const blocks=existing?.blocks??[],fresh=[];
  const normalize=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
  const used=new Set(blocks.map(b=>normalize(b.label)));
  const types=new Set(rows.flatMap(row=>row.results.map(item=>item.type)));
  const current=Object.keys(titles).find(key=>titles[key].includes(existing?.heading));
  if(current)for(const key of current.split(' '))types.add(key);
  const heading=existing&&!current?existing.heading:titles[[...types].sort().join(' ')][es?1:0];
  for(const row of rows){
    if(row.target){
      const block=blocks[Number(row.target)];
      check(block,'Choose a festival on this page.');
      block.source=addResults(block.source,row,es);
    }else{
      const key=normalize(row.year+' '+row.festival);
      check(!used.has(key),'This festival is already listed. Add another result to that entry.');
      used.add(key);
      const label=row.year+' '+plain(row.festival);
      const title=row.url?'['+label+']('+new URL(row.url).href.replaceAll('(','%28').replaceAll(')','%29')+')':label;
      fresh.push(addResults('<section>\n\n#### '+title+'\n\n</section>',row,es));
    }
  }
  if(existing){
    // Keep any custom paragraphs between events, including same-draft prose edits.
    for(const block of blocks.reverse())body=body.slice(0,block.start)+block.source+body.slice(block.end);
    const pos=existing.afterTitle;
    return body.slice(0,pos-existing.heading.length)+[heading,...fresh].join('\n\n')+body.slice(pos);
  }
  const next=[marker,'### '+heading,...fresh,'</section>'].join('\n\n');
  const end=es&&body.includes('class="project-translation ')&&/<\/div>\s*$/.test(body)?body.lastIndexOf('</div>'):body.length;
  return body.slice(0,end).trimEnd()+'\n\n'+next+'\n\n'+body.slice(end);
}
