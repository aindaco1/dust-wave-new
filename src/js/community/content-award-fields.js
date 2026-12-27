import {rowButton} from './content-row.js';
import {escapeEditorAttribute as esc} from '../dust-wave-admin-shell/editor-codec.js';

export function awardFields(row,page,scope,{field,action,select,t}){
  const list=scope+'awards',festivals=row.festivals||[];
  const types={award:t('Award','Premio'),selection:t('Official selection','Selección oficial'),nomination:t('Nomination','Nominación')};
  const festival=t('Festival or event','Festival o evento');
  const required='required pattern=".*\\S.*"';
  return `<section class="box project-awards">
    <h2>${t('Awards & selections','Premios y selecciones')}</h2>
    <p class="hint">${t('Add results for this page. Once published, you can edit them in Body.','Agrega resultados a esta página. Una vez publicados, puedes editarlos en la sección Texto.')}</p>
    ${(page.awards||[]).map((item,i)=>{
      const key=list+'.'+i;
      const name=item.target?festivals[item.target]:t('New festival','Nuevo festival');
      return `<fieldset class="nested" data-row="${key}"><legend>${esc(name||festival)}</legend>
        ${item.target?'':`<div class="award-event">
          <label>${festival}<input data-key="${key}.festival" maxlength="180" value="${esc(item.festival||'')}" ${required}></label>
          <label>${t('Year','Año')}<input data-key="${key}.year" inputmode="numeric" maxlength="4" pattern="[12][0-9]{3}" value="${esc(item.year||'')}" required></label>
        </div>
        <label>${t('Festival link (optional)','Enlace del festival (opcional)')}<input type="url" data-key="${key}.url" value="${esc(item.url||'')}" placeholder="https://" autocapitalize="off" maxlength="1500" pattern="https://.+"></label>`}
        ${item.results.map(({type,detail},n)=>{
          const path=key+'.results.'+n;
          return `<div class="award-result" data-row="${path}">
            <label>${t('Result','Resultado')}<select data-key="${path}.type" data-result>${Object.entries(types).map(([id,label])=>select(id,label,type)).join('')}</select></label>
            <label>${t('Category','Categoría')}<span ${type==='selection'?'':'hidden'}>${t(' (optional)',' (opcional)')}</span><input data-key="${path}.detail" maxlength="250" value="${esc(detail||'')}" ${type==='selection'?'':required}></label>
            ${item.results.length>1?rowButton('remove','remove:'+key+'.results:'+n,t('Remove result','Quitar resultado')+' '+(n+1)):''}
          </div>`;
        }).join('')}
        <div class="group">${action('add:'+key+'.results',t('+ Another result','+ Otro resultado'))}</div>
        ${field({name:'awardArt',label:t('Laurel or photo','Laurel o foto'),type:'image',compact:true},key+'.image')}
        ${item.image?`<label>${t('Image description','Descripción de la imagen')}<input data-key="${key}.alt" maxlength="500" value="${esc(item.alt||'')}" ${required}></label>`:''}
        <div class="group">${i?action('up:'+list+':'+i,t('Move up','Subir')):''}
        ${action('remove:'+list+':'+i,t('Remove entry','Quitar entrada'),'subtle')}</div></fieldset>`;
    }).join('')}
    <div class="award-picker">
    ${festivals.length?`<label>${t('Add to','Agregar a')}<select data-festival>${select('',t('New festival','Nuevo festival'),'')}${festivals.map((name,i)=>select(String(i),name,'')).join('')}</select></label>`:''}
    ${action('add:'+list,t('+ Add result','+ Agregar resultado'))}</div>
  </section>`;
}
