import {createBlockEditor,createBlockModel,selectedTextFormat} from '../dust-wave-admin-shell/block-editor.js';
import {mountRichTextEditor} from '../dust-wave-admin-shell/editor.js';
import {isSafeEditorHref} from '../dust-wave-admin-shell/editor-codec.js';
import {editorProse} from './content-prose.js';

const es={
  content_block_insert:'Agregar bloque',content_block_type:'Tipo de bloque',content_block_text:'Texto',
  content_block_quote:'Cita',content_block_actions_group:'Acciones del bloque',content_block_move_up:'Subir bloque',
  content_block_move_down:'Bajar bloque',content_block_delete:'Eliminar bloque',content_format_group:'Estilo del texto',
  content_format_bold:'Negrita',content_format_italic:'Cursiva',content_format_link:'Enlace',
  content_format_label:'Formato del texto',content_format_paragraph:'Párrafo',content_format_multiple:'Varios',
  content_format_heading_2:'Encabezado 2',content_format_heading_3:'Encabezado 3',content_format_heading_4:'Encabezado 4',
  content_format_unordered_list:'Lista con viñetas',content_format_ordered_list:'Lista numerada'
};
const formats={
  'format-bold':'bold','format-italic':'italic','format-unordered-list':'insertUnorderedList','format-ordered-list':'insertOrderedList'
};
const labels={bold:'Negrita',italic:'Cursiva',heading:'Encabezado',list:'Lista',link:'Enlace',
  formatting:'Formato de %{label}',linkPrompt:'URL del enlace (https://, mailto:, /ruta o #ancla)'};
const fromSource=text=>/^> /m.test(text)&&text.split(/\r?\n/).every(line=>/^>( |$)/.test(line))
  ?{type:'quote',text:text.replace(/^> ?/gm,'')}:{type:'text',body:text};
const toSource=block=>block.type==='quote'
  ?block.text.split('\n').map(line=>line?'> '+line:'>').join('\n'):block.body;

// Each run occupies a fixed part of the source. Never move content through
// protected HTML, references, credits, or a generated Digest caption.
export function mountBody(paper,row,page,hidden,spanish,status){
  const editors=[];
  const t=(key,fallback)=>spanish?es[key]||fallback:fallback;
  const runs=row.layout?.runs??page.body.map((_,i)=>[i]);
  let active;
  const label=index=>(spanish?'Bloque ':'Block ')+(index+1);
  const numberBlocks=()=>paper.querySelectorAll('[contenteditable]').forEach((input,i)=>input.setAttribute('aria-label',label(i)));
  function activate(node,editor){
    if(active!==editor)active?.activate(null);
    active=editor;
    editor.activate(node);
  }
  function field(root,index,source,update){
    root.dataset.prose=index;
    const prose=editorProse(source,row,isSafeEditorHref);
    let initial;
    const input=mountRichTextEditor(root,{
      label:label(index),value:prose.value,labels:spanish?labels:{},
      onChange({html,markdown}){
        if(initial!==undefined)update(html===initial?source:prose.restore(markdown));
      }
    });
    initial=input.getHtml();
    return input.editor;
  }
  for(const run of runs){
    const ids=run.filter(i=>!hidden?.has(i));
    if(!ids.length)continue;
    const first=ids[0],root=document.createElement('div');
    if(row.captions?.[first]){
      const caption=document.createElement('strong');
      caption.className='context';
      caption.textContent=row.captions[first];
      paper.append(caption);
    }
    paper.append(root);
    const inline=row.inline.includes(first);
    if(inline||(row.kind==='digests'&&first<row.layout?.original)){
      // HTML wrappers with ids and generated captions own their outer tag.
      const level=row.layout?.levels[first];
      const prefix=level?'#'.repeat(level)+' ':'';
      field(root,first,prefix+page.body[first],text=>{
        page.body[first]=prefix?text.replace(/^#{2,4} /,''):text;
        status();
      });
      if(inline)for(const action of ['formatBlock:h2','insertUnorderedList']){
        root.querySelector('[data-editor-action="'+action+'"]').hidden=true;
      }
      const plain={activate:node=>root.toggleAttribute('data-active',!!node)};
      root.onfocusin=()=>activate(root,plain);
      if(!active)activate(root,plain);
      continue;
    }
    // Older drafts still use one string per original region. Extra blocks
    // share the last slot, separated by a Markdown paragraph break.
    const blocks=ids.flatMap(i=>page.body[i]?page.body[i].split(/\r?\n\r?\n/).map(fromSource):[]);
    if(!blocks.length)blocks.push(fromSource(''));
    const sync=()=>{
      const lines=blocks.map(toSource);
      ids.forEach((id,i)=>{page.body[id]=i===ids.length-1?lines.slice(i).join('\n\n'):lines[i]??'';});
      status();
    };
    const html=row.layout?.html.includes(first);
    const editor=createBlockEditor(root,{
      model:createBlockModel({getTypes:()=>html?['text']:['text','quote']}),t,
      getBlocks:()=>blocks,setBlocks:next=>blocks.splice(0,blocks.length,...next),
      renderBody(card,block,index){
        const key=block.type==='quote'?'text':'body';
        const surface=document.createElement('div');
        card.append(surface);
        const input=field(surface,ids[index]??first,block[key],text=>{block[key]=text;sync();});
        input.dataset.contentField=key;
        input.dataset.contentIndex=index;
        // The composer supplies the toolbar. Markdown owns alignment and
        // supports emphasis, links and lists, but no inline style attributes.
        for(const el of card.querySelectorAll('[data-content-link-panel],.admin-content-block__toolbar-group--alignment,[data-content-action="format-underline"]'))el.remove();
        const select=card.querySelector('[data-content-action="format-block"]');
        if(select){
          if(!html)select.add(new Option(t('content_block_quote','Quote'),'quote'));
          card.querySelector('.admin-content-block__type').remove();
        }
        for(const button of card.querySelectorAll('[data-content-chrome] button'))button.title=button.getAttribute('aria-label');
        card.querySelector('[data-content-action=format-link]')?.removeAttribute('aria-pressed');
        const toggles=Object.entries(formats).map(([name,command])=>[
          card.querySelector('[data-content-action="'+name+'"]'),command
        ]);
        const format=()=>{
          if(select)select.value=selectedTextFormat(input);
          for(const [button,command] of toggles)button?.setAttribute('aria-pressed',String(document.queryCommandState(command)));
        };
        input.onfocus=input.onkeyup=input.onmouseup=input.oninput=format;
        if(select)select.value=input.querySelector('h2,h3,h4')?.localName||'p';
      },
      onMutation(){numberBlocks();sync();}
    });
    const format=action=>control=>{
      const card=control.closest('.admin-content-block');
      const input=card.querySelector('[contenteditable]');
      const value=control.value;
      if(action==='formatBlock'&&value==='quote'){
        editor.mutate('type',Number(control.dataset.contentIndex),'quote');
        return;
      }
      input.focus();
      if(action==='createLink')card.querySelector('[data-editor-action=createLink]').click();
      else document.execCommand(action,false,value||null);
      input.oninput();
    };
    editor.bind({
      focus:event=>{if(event.target.closest('.admin-content-block'))activate(event.target,editor);},
      actions:{
        ...Object.fromEntries(Object.entries(formats).map(([key,command])=>[key,format(command)])),
        'format-link':format('createLink'),'format-block':format('formatBlock')
      }
    });
    editor.render();
    editors.push(editor);
    if(!active)activate(root.querySelector('.admin-content-block'),editor);
  }
  if(!paper.childElementCount)paper.textContent=spanish?'Esta página utiliza HTML personalizado.':'This page uses custom HTML. Open Preview to review it.';
  numberBlocks();
  return ()=>editors.forEach(editor=>editor.destroy());
}
