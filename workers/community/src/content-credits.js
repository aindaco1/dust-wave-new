// Project credits stay in the body, in the language and position of each page.
export const creditTitles={crew:['Crew','Equipo'],cast:['Cast','Reparto'],thanks:['Special Thanks','Agradecimientos']};
function check(ok){
  if(!ok)throw Object.assign(new Error('Check the credit names and roles.'),{status:422});
}
export function checkCredits(credits){
  if(credits===undefined)return;
  check(credits&&typeof credits==='object'&&!Array.isArray(credits));
  for(const [key,rows] of Object.entries(credits)){
    check(Object.hasOwn(creditTitles,key)&&Array.isArray(rows)&&rows.length<=150);
    for(const row of rows){
      check(row&&typeof row==='object'&&!Array.isArray(row));
      if(Object.hasOwn(row,'note')){
        check(Number.isInteger(row.note)&&row.note>=0&&Object.keys(row).length===1);
        continue;
      }
      check(Object.keys(row).length===2);
      for(const value of [row.role,row.name]){
        check(typeof value==='string'&&value.length<=2000&&!/[<>\x00-\x1f]|\{[{%#]/.test(value));
      }
      check(row.name.trim());
    }
  }
}

const span=text=>'<span>'+text.trim().replaceAll('&','&amp;')+'</span>';
function creditEdits(groups={},credits,language,bodyLength){
  checkCredits(credits);
  const edits=[];
  for(const key of Object.keys(creditTitles)){
    const rows=credits?.[key];
    if(!rows)continue;
    const group=groups[key],notes=group?.notes||[];
    if(JSON.stringify(rows)===JSON.stringify(group?.rows||[]))continue;
    let next=0;
    const lines=rows.map(row=>{
      if('note' in row){
        check(row.note===next++&&notes[row.note]);
        return notes[row.note];
      }
      const role=row.role.trim();
      const join=/\b(by|por|de|featuring|presentando)$/i.test(role)?' ':' — ';
      return (role?span(role)+join:'')+span(row.name);
    });
    check(next===notes.length);
    for(const index of group?.breaks||[])if(lines[index])lines[index-1]+='<br>';
    const title=group?.heading||creditTitles[key][language==='es'?1:0];
    const html=lines.length?'<h3>'+title.replaceAll('&','&amp;')+'</h3>\n<p class="project-credits">'+lines.join('<br>\n')+'</p>':'';
    if(group)edits.push([group.start,group.end,html]);
    else edits.push([bodyLength,bodyLength,'\n\n'+html+'\n']);
  }
  return edits;
}

// Offsets always refer to the original document. A draft from an older editor
// can still patch its original paragraphs, but never overlap a changed group.
export function applyBodyEdits(body,edits,groups,credits,language){
  // Insert the body first when both the prose and new groups start at offset 0.
  edits.push(...creditEdits(groups,credits,language,body.length));
  let boundary=body.length;
  for(const [start,end,text] of edits.sort((a,b)=>a[0]-b[0]||a[1]-b[1]).reverse()){
    check(end<=boundary);
    body=body.slice(0,start)+text+body.slice(end);
    boundary=start;
  }
  return body;
}
