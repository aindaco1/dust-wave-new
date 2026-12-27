import {escapeEditorAttribute as esc} from '../dust-wave-admin-shell/editor-codec.js';

const paths={up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',remove:'M6 6l12 12M18 6L6 18'};
export function rowButton(icon,command,label,disabled=false){
  const desc=esc(label);
  return `<button type="button" class="row-action" data-do="${esc(command)}" aria-label="${desc}" title="${desc}" ${disabled?'disabled':''}>
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="${paths[icon]}"/></svg></button>`;
}
