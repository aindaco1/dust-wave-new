import { creditTitles } from './content-credits.js';
import { escapeEditorAttribute as esc, sanitizeClipboardHtml } from '../dust-wave-admin-shell/editor-codec.js';

export function creditFields(row,page,language,t,open){
  const hidden=new Set();
  const sections=Object.entries(creditTitles).map(([key,titles])=>{
    const group=row.credits?.[key];
    // A pre-upgrade draft may already edit a line in this section. Keep that
    // draft's paragraph controls until it publishes or the draft is discarded.
    if(group?.indices.some(i=>page.body[i]!==row.base.body[i]))return '';
    for(const i of group?.indices||[])hidden.add(i);
    const rows=page.credits?.[key]??group?.rows??[];
    const title=group?.heading||titles[language==='es'?1:0];
    const label=key==='cast'?t('Character','Personaje'):t('Role','Función');
    const name=t('Name','Nombre');
    const add=t('Add credit','Agregar crédito');
    return `<details data-credits="${key}" ${open.has(key)?'open':''}>
      <summary>${esc(title)} <span>${rows.filter(r=>!('note' in r)).length}</span></summary>
      ${rows.map((item,i)=>{
        if('note' in item)return `<p class="credit-note">${sanitizeClipboardHtml(group?.notes[item.note]||'')}</p>`;
        const number=i+1;
        const button=(op,label,path,disabled=false)=>{
          const desc=esc(`${label} · ${title} ${number}`);
          return `<button type="button" data-do="credit-${op}:${key}:${i}" aria-label="${desc}" title="${desc}" ${disabled?'disabled':''}>
            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="${path}"/></svg></button>`;
        };
        return `<div class="credit-row" role="group" aria-label="${esc(title)} ${number}" data-credit="${i}">
          <label>${label}<input data-part="role" maxlength="2000" value="${esc(item.role)}"></label>
          <label>${name}<input data-part="name" required pattern=".*\\S.*" maxlength="2000" value="${esc(item.name)}"></label>
          <div>${button('up',t('Move up','Subir'),'M5 15l7-7 7 7',!i)}
          ${button('down',t('Move down','Bajar'),'M5 9l7 7 7-7',number===rows.length)}
          ${button('remove',t('Remove','Quitar'),'M6 6l12 12M18 6L6 18')}</div></div>`;
      }).join('')}
      <button type="button" data-do="credit-add:${key}" aria-label="${add} · ${esc(title)}">+ ${add}</button>
    </details>`;
  }).join('');
  const html=`<section class="box project-credits"><h2>${t('Credits','Créditos')}</h2>
    <p class="hint">${language==='es'?t('Shown on the Spanish page.','Se muestran en la página en español.'):t('Shown on the English page.','Se muestran en la página en inglés.')}
    ${t('Leave the role blank for a name alone.','Deja la función en blanco para mostrar solo el nombre.')}</p>
    ${sections}</section>`;
  return {html,hidden};
}

// Sparse overrides leave every untouched credit block byte-for-byte intact.
export function editCredit(row,page,key,index,op,value){
  const original=row.credits?.[key]?.rows||[];
  const rows=page.credits?.[key]??structuredClone(original);
  let at=Number(index);
  if(op==='credit-add')at=rows.push({role:'',name:''})-1;
  else if(op==='credit-remove')rows.splice(at,1);
  else if(op==='role'||op==='name')rows[at][op]=value;
  else{
    const dest=at+(op==='credit-up'?-1:1);
    [rows[dest],rows[at]]=[rows[at],rows[dest]];
    at=dest;
  }
  const credits=page.credits??={};
  if(JSON.stringify(rows)===JSON.stringify(original))delete credits[key];
  else credits[key]=rows;
  if(!Object.keys(credits).length)delete page.credits;
  return Math.min(at,rows.length-1);
}
