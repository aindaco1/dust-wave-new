import { creditFields, editCredit } from './content-credit-fields.js';
import { editorProse } from './content-prose.js';
import '../dust-wave-admin-shell/multi-item-input-browser.js';
import { syncVideoField } from '../dust-wave-admin-shell/video-field.js';
import { videoMatches } from './content-media.js';
import { fieldLabel, choiceLabel, contentMessage } from './content-labels.js';
import { bindDerivedField } from '../dust-wave-admin-shell/derived-field.js';
import { contentSlug, startEntry } from './content-name.js';
import { hostedContent } from './content-hosted.js';
import { mountRichTextEditor } from '../dust-wave-admin-shell/editor.js';
import { escapeEditorAttribute, isSafeEditorHref, sanitizeClipboardHtml } from '../dust-wave-admin-shell/editor-codec.js';

const spanish=document.documentElement.lang==='es';
const t=(en,es)=>spanish?es:en;
const names={news:t('News','Noticias'),posts:t('Film projects','Proyectos'),members:t('Members','Integrantes'),digests:t('DIY Digests','Boletines DIY')};
const esc=value=>escapeEditorAttribute(String(value??''));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const action=(name,text,css='')=>`<button type="button" class="${css}" data-do="${esc(name)}">${text}</button>`;
const primary='community-admin__primary';
const endpoint='/admin/content/';
const thumb=path=>'/api/community/v1'+endpoint+'thumb?path='+encodeURIComponent(path);
const image=(path,alt='')=>path?`<img src="${esc(path.startsWith('/img/')&&!/^\/img\/(review|content)\//.test(path)?path:thumb(path))}" loading="lazy" alt="${esc(alt)}">`:'';
const select=(value,label,current)=>`<option value="${esc(value)}" ${value===current?'selected':''}>${esc(label)}</option>`;
const icon=path=>`<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const arrow=icon('M4 12h16m-7-7 7 7-7 7'),back=icon('M20 12H4m7-7-7 7 7 7');
const magnify=icon('M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6');

export function mountContent(panel,{client,onUnauthorized,hosted=false}) {
  const $=s=>panel.querySelector(s);
  const request=(path,data)=>client.request(endpoint+path,data?{method:'POST',body:data}:{});
  const api=hosted?hostedContent(request):request;
  const mode=hosted?t('Website','Sitio web'):t('Local review','Revisión local');
  const tabs=Object.keys(names);
  const labels={posts:t('New film','Nueva película'),news:t('New story','Nueva noticia'),members:t('Add member','Agregar integrante')};
  const entryLabels={posts:t('English title','Título en inglés'),news:t('Headline','Titular'),members:t('Display name','Nombre para mostrar')};
  let kind='news',catalog,row,values,saved,query='',filter='',busy=false,closed=false,pick;
  let filmLanguage='en';
  const newFilm=()=>row?.kind==='posts'&&row.sha===null;
  const starting=()=>row?.sha===null&&!row.stage&&kind!=='digests';
  const spanishPage=()=>newFilm()&&filmLanguage==='es';
  const currentPage=()=>spanishPage()?values.es:values;
  const dirty=()=>!!row && !same(values,saved);
  const confirmLeave=()=>!dirty()||confirm(t('Discard your unsaved edits?','¿Descartar los cambios sin guardar?'));
  const notice=message=>{$('[data-feedback]').textContent=message;};
  const payload=()=>({id:row.id,sha:row.sha,revision:row.revision,values,language:spanish?'es':'en'});
  const shell=html=>{
    panel.innerHTML=`<p data-feedback role="alert"></p>${html}<dialog aria-labelledby="dw-content-title"></dialog>`;
    $('dialog').onclose=event=>{if(!event.target.open)event.target.replaceChildren();};
  };
  function modal(title,html,css=''){
    const dialog=$('dialog');
    dialog.className=css;
    dialog.innerHTML=`<div class="bar"><h2 id="dw-content-title">${esc(title)}</h2>${action('close',t('Close','Cerrar'))}</div>${html}`;
    dialog.showModal();
  }
  async function run(task){
    if(busy||closed)return;
    busy=true;
    panel.setAttribute('aria-busy','true');
    try{await task();}
    catch(error){
      if(!closed && !onUnauthorized(error)){
        if($('dialog')?.open)$('dialog').close();
        if(!$('[data-feedback]'))shell('');
        notice(contentMessage(error.message,spanish));
        $('[data-feedback]').scrollIntoView({block:'center'});
      }
    }finally{busy=false;panel.removeAttribute('aria-busy');}
  }
  async function browse(){
    const data=await api('library');
    if(closed)return;
    catalog=data;
    row=null;
    library();
  }
  function library(){
    const items=catalog.items.filter(i=>i.kind===kind);
    const label=names[kind];
    const groups=tabs.map(key=>`<button type="button" data-do="tab:${key}" aria-pressed="${key===kind}">${names[key]} <span>${catalog.items.filter(i=>i.kind===key).length}</span></button>`).join('');
    const add=kind==='digests'?action('import',t('Import Digest','Importar boletín'),primary):action('create','＋ '+labels[kind],primary);
    shell(`<div class="bar collections"><div class="group">${groups}</div>${add}</div>
      <div class="bar tools community-form">
        <label class="find">${magnify}<input type="search" aria-label="${t('Search','Buscar')}" value="${esc(query)}" placeholder="${t('Search','Buscar')} ${label.toLowerCase()}"></label>
        <select aria-label="${t('Filter entries','Filtrar entradas')}" data-filter>${select('',t('All entries','Todo'),filter)}${select('draft',t('Drafts','Borradores'),filter)}${select('live',t('Published','Publicado'),filter)}</select>
        <span class="local">${mode}</span>
      </div><div class="tiles ${kind}"></div>`);
    const draw=()=>{
      const list=items.filter(i=>(!filter||(i.draft?'draft':'live')===filter) &&
        (i.title+' '+i.slug).toLowerCase().includes(query.trim().toLowerCase()));
      list.sort((a,b)=>kind==='members'?a.column.localeCompare(b.column)||a.order-b.order:String(b.date).localeCompare(String(a.date)));
      $('.tiles').innerHTML=list.map(i=>{
        const date=i.date&&Number.isFinite(Date.parse(i.date))?new Intl.DateTimeFormat(spanish?'es':'en-US',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(i.date)):'';
        const info=kind==='members'?(i.column==='left'?t('Left','Izquierda'):t('Right','Derecha'))+' · '+i.order:date;
        return `<button type="button" class="tile" data-do="entry:${esc(i.id)}">
          ${image(i.img)}<span class="tile-body"><span class="label">${esc(info)}${i.draft?`<b>${t('Draft','Borrador')}</b>`:kind==='posts'?i.translated?'<span>EN + ES</span>':'<span>EN</span>':arrow}</span>
          <strong>${esc(i.title)}</strong></span></button>`;
      }).join('')||`<p>${t('No matching entries.','Sin resultados.')}</p>`;
    };
    $('input[type=search]').oninput=e=>{query=e.target.value;draw();};
    $('[data-filter]').onchange=e=>{filter=e.target.value;draw();};
    draw();
  }

  function replace(next){
    row=next;
    values=structuredClone(row.values);saved=structuredClone(starting()?row.base:values);
    editor();
  }
  async function entry(id,create=false,initial){
    const result=await api('record?id='+encodeURIComponent(id)+(create?'&create=1':''));
    if(initial)result.values={...result.values,...initial};
    filmLanguage='en';
    if(!closed){replace(result);panel.scrollIntoView({block:"start"});}
  }
  const parts=path=>path.split('.');
  const read=path=>parts(path).reduce((obj,key)=>obj?.[key],values);
  function set(path,value){
    const keys=parts(path),key=keys.pop(),obj=keys.reduce((o,k)=>o[k],values);
    const before=parts(path).reduce((o,k)=>o?.[k],saved);
    if((value===''||value==null) && (before==null||newFilm()) && !keys.length){
      if(before===null)obj[key]=null;else delete obj[key];
    }else obj[key]=value;
    status();
  }
  function status(){
    const locked=['queued','committed'].includes(row.stage);
    const label=locked?(row.stage==='queued'?t('Queued','En cola'):t('Committed · awaiting site','En espera del sitio')):row.stale?t('Source changed','Origen modificado'):dirty()?t('Unsaved changes','Sin guardar'):
      row.stage==='failed'?t('Publication failed · review draft','Error de publicación'):!same(row.base,values)?hosted?t('Draft','Borrador'):t('Local draft','Borrador local'):row.sha?t('Published','Publicado'):t('New','Nuevo');
    $('[data-status]').textContent=label;
    $('[data-do=save]').disabled=locked||row.stale||!dirty();
    if(locked){
      for(const el of panel.querySelectorAll('.columns input,.columns button,.columns select,.columns textarea'))el.disabled=true;
      for(const el of panel.querySelectorAll('[contenteditable]'))el.contentEditable='false';
    }
    $('[data-do=undo]').disabled=!dirty()||(starting()&&same(values,row.values));
  }
  function field(f,path=f.name){
    const val=read(path),key=esc(path),label=esc(fieldLabel(f,spanish)),attr=`data-key="${key}"`;
    const choice=f.options?.values||[];
    const multiple=f.options?.multiple||f.list;
    if(f.type==='code'&&f.options?.lang==='html'){
      return val?`<div class="caption-preview"><strong>${t('Poster caption','Pie del cartel')} · ${t('Read only','Solo lectura')}</strong>
        <p>${sanitizeClipboardHtml(val)}</p></div>`:'';
    }
    if(path==='directors')return `<div data-directors><label for="film-directors">${label}</label>
      <input id="film-directors" class="admin-items__input" data-key="directors" aria-describedby="director-hint">
      <small id="director-hint">${t('Press Enter after each name or paste a comma-separated list.','Pulsa Intro después de cada nombre o pega una lista separada por comas.')}</small></div>`;
    if(path==='tags'&&kind==='posts')return filmTags();
    if(f.name==='id'&&path.includes('projectVideos.')){
      return `<div data-video><label>${label}<input ${attr} value="${esc(val)}" spellcheck="false" autocapitalize="off"></label>
        <a hidden rel="noopener noreferrer" target="_blank">${t('Preview video','Ver video')} ↗</a></div>`;
    }
    if(multiple && f.type==='select'){
      return `<fieldset><legend>${label}</legend>${choice.map(v=>`<label class="tick"><input type="checkbox" data-set="${key}" value="${esc(v.value)}" ${val?.includes(v.value)?'checked':''}> ${esc(choiceLabel(v,spanish))}</label>`).join('')}</fieldset>`;
    }
    if(multiple && ['image','object'].includes(f.type)){
      const items=val||[];
      return `<fieldset><legend>${label}</legend>${items.map((_,n)=>`<div class="nested" data-row="${key}.${n}">
        ${f.type==='object'?f.fields.map(child=>field(child,path+'.'+n+'.'+child.name)).join(''):field({...f,options:{...f.options,multiple:false}},path+'.'+n)}
        ${n?action('up:'+key+':'+n,t('Move up','Subir')+' · '+label+' '+(n+1)):''} ${action('remove:'+key+':'+n,t('Remove','Quitar')+' · '+label+' '+(n+1))}</div>`).join('')}
        ${action((f.type==='object'?'add:':'append:')+key,t('Add','Agregar')+' · '+label)}</fieldset>`;
    }
    if(['image','file'].includes(f.type)){
      return `<div class="asset"><span>${label}</span>${f.type==='image'?image(val):''}<small>${esc(val?.split('/').at(-1))}</small>
        <div>${action('pick:'+key+':'+f.type,(val?t('Replace','Cambiar'):t('Choose','Elegir'))+' · '+label)}
        ${val&&!f.required && !/^\d+$/.test(parts(path).at(-1))?action('clear:'+key,t('Clear','Quitar')+' · '+label):''}</div></div>`;
    }
    if(f.type==='boolean')return `<label class="tick"><input type="checkbox" ${attr} ${val?'checked':''}> ${label}</label>`;
    const text=Array.isArray(val)?val.join(', '):val;
    let control;
    if(newFilm()&&path==='title'){
      control=`<input ${attr} value="${esc(val)}" readonly>`;
    }else if(f.type==='number'){
      control=`<input ${attr} type="number" min="1" max="100000" step="1" inputmode="numeric" value="${esc(text)}" ${f.required?'required':''}>`;
    }else if(f.name==='website'){
      control=`<input ${attr} type="url" autocomplete="url" placeholder="https://" autocapitalize="off" value="${esc(text)}">`;
    }else if(f.type==='date'){
      const stamp=String(val||'');
      control=`<input ${attr} type="date" value="${esc(stamp.slice(0,10))}" data-time="${esc(stamp.slice(10))}">`;
    }else if(f.type==='select') control=`<select ${attr}>${f.required&&val?'':select('',f.required?t('Choose…','Elegir…'):'—',val)}${choice.map(v=>select(v.value??v,choiceLabel(v,spanish),val)).join('')}</select>`;
    else if(['title','imgAlt','summary','share_text','caption'].includes(f.name)){
      control=`<textarea ${attr} ${/<[^>]+>/.test(val)?'readonly':''}>${esc(text)}</textarea>`;
    } else control=`<input ${attr} type="text" value="${esc(text)}" ${f.name==='slug'?'readonly':''} ${multiple?'data-list':''}>`;
    return `<label>${label}${multiple?t(' · comma separated',' · separados por comas'):''}${control}</label>`;
  }

  function filmTags(){
    const locale=spanish?'es':'en',tags=values.tags||[],labels=catalog.filmTags||{};
    const name=id=>labels[id]?.[locale]||id;
    const excluded=new Set(tags);
    if(excluded.has('released'))excluded.add('coming-soon');
    if(excluded.has('coming-soon'))excluded.add('released');
    const choices=Object.keys(labels).filter(id=>!excluded.has(id)).sort((a,b)=>name(a).localeCompare(name(b),locale));
    return `<label>${t('Archive tags','Etiquetas del archivo')}<select data-film-tags>
      ${select('',t('Add a tag…','Agregar etiqueta…'),'')}${choices.map(id=>select(id,name(id))).join('')}</select></label>
      <div class="group film-tags">${tags.map(id=>action('untag:'+id,esc(name(id))+' ×')).join('')}</div>
      ${newFilm()?'':`<div class="group"><label>${t('Custom tag','Etiqueta personalizada')}<input data-custom-tag autocapitalize="off" pattern="[a-z0-9]+(-[a-z0-9]+)*"></label>${action('custom-tag',t('Add tag','Agregar etiqueta'))}</div>`}`;
  }
  function editor(){
    const expanded=$('details.box')?.open;
    const film=newFilm(),copy=currentPage(),prefix=spanishPage()?'es.':'';
    const open=new Set([...panel.querySelectorAll('[data-credits][open]')].map(el=>el.dataset.credits));
    const credits=kind==='posts'?creditFields(row,copy,spanishPage()?'es':row.kind,t,open):null;
    const supported=row.fields;
    const section=(keys,scope='')=>keys.map(key=>supported.find(f=>f.name===key)).filter(Boolean).map(f=>field(f,scope+f.name)).join('');
    const primaryKeys=['name','title','summary','column','order','instagram','website','directors','tags'];
    const pair=['author','date'];
    const art=['img','imgAlt','imgDisplay','imgInvert'];
    const extra=supported.filter(f=>![...primaryKeys,...pair,...art,'slug'].includes(f.name)&&
      !(spanishPage()&&(f.name.startsWith('hoverVideo')||f.name==='syndicate')));
    const language=row.companion?action('entry:'+row.companion,row.kind==='es'?'English':'Español'):'';
    const changed=!!row.stage||(!starting()&&!same(row.values,row.base));
    shell(`<div class="bar heading"><div class="group">${action('back',back+' '+names[kind],'subtle')}${language}<span class="local" data-status></span></div>
      <div class="group">${action('undo',t('Undo edits','Deshacer'),'subtle') }${action('preview',t('Preview','Vista previa'))}${action('save',t('Save draft','Guardar'),primary)}</div></div>
      <div class="columns community-form"><div>
      ${film?`<section class="box film-copy"><div class="bar"><h2>${t('Film page','Página de la película')}</h2>
        <div class="group languages">${['en','es'].map(lang=>`<button type="button" data-do="language:${lang}" aria-pressed="${filmLanguage===lang}">${lang==='en'?'English':'Español'}</button>`).join('')}</div></div>
        ${section(['title','summary','imgAlt'],prefix)}</section>`:`<section class="box"><h2>${kind==='members'?t('Member profile','Perfil'):kind==='posts'?t('Project details','Proyecto'):t('Story details','Artículo')}</h2>
        ${section(primaryKeys)}${kind==='members'?'':`<div class="pair">${section(pair)}</div>`}</section>`}
      ${copy.body||'issue' in values?`<section class="box"><div class="bar"><h2>${t('Body','Texto')}</h2>${action('block',t('Insert HTML / Markdown','Insertar HTML / Markdown'))}</div>
        ${'issue' in values?`<label>${t('Generated Digest · HTML / Markdown','Boletín generado · HTML / Markdown')}<textarea class="source" spellcheck="false" data-key="issue">${esc(values.issue)}</textarea></label>`:`<p class="hint">${film?t('Write in the selected language. Switch tabs to edit the other page.','Escribe en el idioma seleccionado. Cambia de pestaña para editar la otra página.'):t('Formatting applies to the selected paragraph. Embedded media and custom HTML stay in place.','El formato se aplica al párrafo seleccionado. Se conservan los archivos multimedia y el HTML.')}</p>
        <div class="paper">${copy.body.map((_,i)=>credits?.hidden.has(i)?'':`${row.captions?.[i]?`<strong class="context">${esc(row.captions[i])}</strong>`:''}<div data-prose="${i}"></div>`).join('')||t('This page uses custom HTML. Open Preview to review it.','Esta página utiliza HTML personalizado.')}</div>`}
        ${(copy.blocks||[]).map(({position,text},i)=>`<fieldset><legend>HTML / Markdown · ${i+1}</legend>
        <label>${t('Position','Posición')}<select data-key="${prefix}blocks.${i}.position">${select('start',t('Before body','Al inicio'),position)}${select('end',t('After body','Al final'),position)}</select></label>
        <textarea class="source" spellcheck="false" aria-label="HTML / Markdown ${i+1}" data-key="${prefix}blocks.${i}.text">${esc(text)}</textarea>
        ${action('remove:'+prefix+'blocks:'+i,t('Remove block','Quitar bloque')+' '+(i+1))}</fieldset>`).join('')}</section>`:''}
      ${credits?.html||''}
      ${extra.length?`<details class="box" ${expanded?'open':''}><summary>${t('Media, sharing and feeds','Medios, enlaces y canales')}</summary>${extra.map(f=>field(f,prefix+f.name)).join('')}</details>`:''}</div>
      <aside><section class="box">${film?`<h2>${t('Both pages','Ambas páginas')}</h2>
        <p class="hint">${t('The date, directors, tags and image apply to both pages. They publish together under Film.','La fecha, la dirección, las etiquetas y la imagen se comparten. Ambas páginas se publican juntas como Película.')}</p>
        ${section(['date','directors'])}${filmTags()}${section(['img','imgDisplay','imgInvert'])}`:section(art)}</section>
      <section class="box"><h2>${mode}</h2><small>${esc(film?'/project/'+row.slug+'.html':row.path)}</small><p class="hint">${hosted?t('Save, preview the saved draft, then queue it for publication. The site updates after the build passes.','Guarda y revisa el borrador antes de enviarlo a publicación.'):t('Only this computer stores drafts. Preview builds a private copy of the site.','Los borradores y las vistas previas se guardan en este equipo.')}</p>
      ${changed?action('discard',t('Discard draft','Descartar borrador')):''}</section></aside></div>`);
    const directors=$('[data-directors] input');
    if(directors){
      const items=globalThis.DustWaveAdminShellMultiItem.create(document,{
        input:directors,values:values.directors||[],normalize:name=>name.trim(),
        removeLabel:name=>t('Remove ','Quitar ')+name
      });
      items.addEventListener('input',()=>set('directors',items.values()));
    }
    const custom=$('[data-custom-tag]');
    if(custom)custom.onkeydown=event=>{
      if(event.key==='Enter'&&!event.isComposing){event.preventDefault();$('[data-do=custom-tag]').click();}
    };
    for(const link of panel.querySelectorAll('[data-do^="untag:"]')){
      link.setAttribute('aria-label',t('Remove tag ','Quitar etiqueta ')+link.textContent.slice(0,-2));
    }
    for(const field of panel.querySelectorAll('[data-video]')){
      const input=field.querySelector('input'),provider=field.closest('.nested').querySelector('select');
      const refresh=()=>syncVideoField(input,field.querySelector('a'),provider.value,
        t('Use a link or ID from the selected provider.','Usa un enlace o código de la plataforma seleccionada.'));
      input.oninput=refresh;
      provider.oninput=()=>{
        refresh();
        if(input.value)set(input.dataset.key,input.value);
      };
      if(input.value){
        refresh();
        const original=parts(input.dataset.key).slice(0,-1).reduce((o,k)=>o?.[k],row.base);
        if(original?.id===input.value&&original.type===provider.value)input.setCustomValidity('');
      }
    }
    for(const root of panel.querySelectorAll('[data-prose]')){
      const index=Number(root.dataset.prose),original=copy.body[index];
      const prose=editorProse(original,row,isSafeEditorHref);
      let initial;
      const instance=mountRichTextEditor(root,{label:t('Paragraph ','Párrafo ')+(index+1),value:prose.value,
        labels:spanish?{bold:'Negrita',italic:'Cursiva',heading:'Encabezado',list:'Lista',link:'Enlace',
          formatting:'Formato de %{label}',linkPrompt:'URL del enlace (https://, mailto:, /ruta o #ancla)'}:{},
        onChange({html,markdown}){
          if(initial===undefined)return;
          copy.body[index]=html===initial?original:prose.restore(markdown);
          status();
        }});
      initial=instance.getHtml();
      if(row.inline.includes(index))for(const cmd of ['formatBlock:h2','insertUnorderedList']){
        root.querySelector('[data-editor-action="'+cmd+'"]')?.setAttribute('hidden','');
      }
      root.onfocusin=()=>{$('[data-active]')?.removeAttribute('data-active');root.setAttribute('data-active','');};
    }
    $('[data-prose]')?.setAttribute('data-active','');
    status();
  }
  function media(path,type,append){
    pick={path,append};
    const name=parts(path).at(-1);
    const title=type==='file'?fieldLabel(row.fields.find(f=>f.name===name),spanish):t('Media library','Biblioteca');
    modal(esc(title),`<label class="find">${magnify}<input aria-label="${t('Find a file','Buscar archivo')}" type="search" placeholder="${t('Search by filename or folder','Buscar por nombre o carpeta')}"></label><div class="library${type==='file'?' video-files':''}"></div>`);
    const input=$('dialog input');
    if(type!=='file'){
      const file=document.createElement('input');
      file.type='file';file.accept='image/png,image/jpeg,image/webp';
      file.onchange=()=>run(async()=>{
        const upload=file.files[0];
        if(!upload)return;
        if(upload.size>8*1024*1024)throw new Error(t('Choose an image up to 8 MB.','Tamaño máximo de 8 MB.'));
        const {image}=await client.request(endpoint+'upload',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:upload});
        if(closed||!$('dialog').open)return;
        if(!catalog.media.includes(image))catalog.media.unshift(image);
        await dispatch(['choose',catalog.media.indexOf(image)]);
      });
      const label=document.createElement('label');
      label.className='upload';
      label.textContent=t('Stage an image · JPEG, PNG or WebP up to 8 MB','Imagen local · JPEG, PNG o WebP de hasta 8 MB');
      label.append(file);
      $('.library').before(label);
    }
    const draw=()=>{
      $('.library').innerHTML=catalog.media.map((file,index)=>({file,index})).filter(({file})=>
        (type==='file'?videoMatches(name,file):!/\.(mp4|webm|mov)$/i.test(file))&&file.toLowerCase().includes(input.value.trim().toLowerCase()))
        .map(({file,index})=>action('choose:'+index,(type==='file'?'':image(file))+esc(file.split('/').at(-1)))).join('');
      if(!$('.library').childElementCount)$('.library').textContent=t('No matching files.','No se encontraron archivos.');
    };
    input.oninput=draw;draw();input.focus();
  }
  async function preview(){
    notice(t('Building a private preview…','Preparando vista previa…'));
    const snapshot=structuredClone(values);
    const result=await api('preview',payload());
    if(closed)return;
    if(!same(snapshot,values))return notice(t('Edits changed. Preview again.','Vuelve a abrir la vista previa.'));
    notice('');
    const url=row.url&&row.url!==result.url?row.url+' → '+result.url:result.url;
    const diff=Object.keys({...row.base,...values}).filter(k=>!same(row.base[k],values[k]));
    const approve=hosted&&!dirty()&&!row.stale&&['draft','failed'].includes(row.stage);
    const token=approve?await api('authorize-preview',payload()):null;
    if(closed||!same(snapshot,values))return;
    modal(hosted?t('Content preview','Vista del contenido'):t('Page preview','Vista previa'),`<div class="bar"><div class="group community-form">
      ${result.es?`<select data-preview-language aria-label="${t('Preview language','Idioma de vista previa')}">${select('en','English',filmLanguage)}${select('es','Español',filmLanguage)}</select>`:''}
      <small data-preview-path>${esc(url)}</small></div><div class="group">${action('wide',t('Desktop','Escritorio'))}${action('phone',t('Phone','Móvil'))}</div></div>
      ${hosted?`<div class="bar"><small>${t('Content only. Final layout is built by Eleventy.','Solo el contenido. Eleventy crea la página final.')}</small>${approve?action('publish',result.es?t('Queue both pages','Enviar ambas páginas'):t('Queue for publication','Enviar a publicación'),primary):dirty()?t('Save and preview again to publish.','Guarda y revisa de nuevo para publicar.'):''}</div>`:''}
      <small>${result.es?esc(['Film · Película',...(values.tags||[]).map(id=>catalog.filmTags[id]?.[spanish?'es':'en']||id)].join(' · ')):esc([...diff,...result.feed].join(' · '))}</small>
      <iframe sandbox="" referrerpolicy="no-referrer" title="${t('Website preview','Vista previa')}"></iframe>`,'page-preview');
    if(approve)$('dialog').dataset.key=token.key;
    const policy=`default-src 'none'; img-src ${location.origin} data:; style-src ${location.origin} 'unsafe-inline'; font-src ${location.origin}; form-action 'none'; base-uri 'none'`;
    // Use a sandbox with no script or same-origin access, including for unsaved source.
    function show(page){
      let html=page.html;
      $('[data-preview-path]').textContent=result.es?page.url:url;
      if(hosted){
        for(const [path,asset] of Object.entries(values.assets||{}))html=html.replaceAll(path,thumb(asset));
        html=html.replace(/\/img\/content\/[a-f0-9]{64}\.(jpeg|png|webp)/g,thumb);
      }
      $('iframe').srcdoc=html.replace(/<(a|button|form|iframe)\b/gi,'<$1 inert').replace(/<head[^>]*>/i,m=>m+`<meta http-equiv="Content-Security-Policy" content="${policy}"><style>a,button,form,iframe{pointer-events:none!important}</style>`);
    }
    if(result.es)$('[data-preview-language]').onchange=e=>show(e.target.value==='es'?result.es:result);
    show(result.es&&spanishPage()?result.es:result);
  }
  async function dispatch([op,key,index]){
    if(op==='tab'){kind=key;query='';filter='';library();}
    if(op==='back'&&confirmLeave()){await browse();panel.scrollIntoView({block:'start'});}
    if(op==='entry'&&confirmLeave())await entry(key);
    if(op==='block'){
      const blocks=currentPage().blocks??=[];
      blocks.push({position:'end',text:''});
      editor();
      const field=$('[data-key="'+(spanishPage()?'es.':'')+'blocks.'+(blocks.length-1)+'.text"]');
      field.focus();field.scrollIntoView({block:'center'});
    }
    if(op==='import'){
      modal(t('Import Digest','Importar boletín'),`<section class="community-form">
        <label>${t('Choose the generated .md file or paste its entire contents, including the header.','Elige un archivo .md o pega todo el contenido, incluido el encabezado.')}<input type="file" accept=".md,text/markdown" data-digest></label>
        <textarea class="source" aria-label="Markdown" spellcheck="false" data-source></textarea>
        <label>${t('Optional · new Digest JPEGs and waveform JSON files','Opcional · imágenes JPEG y archivos JSON nuevos')}<input data-assets type="file" multiple accept=".jpg,.jpeg,.json"></label>
        <p role="status" data-issue-error></p>${action('read',t('Review import','Revisar'),primary)}</section>`);
      $('[data-digest]').onchange=async e=>{
        const file=e.target.files[0];
        if(file&&file.size<=360000)$('[data-source]').value=await file.text();
      };
    }
    if(op==='read'){
      const warn=$('[data-issue-error]');
      try{
        const issue=await api('import',{source:$('[data-source]').value});
        const existing=catalog.items.find(i=>i.id===issue.id);
        if(existing&&!confirm(t('Replace this issue in the editor? Nothing changes until you save.','¿Reemplazar el boletín en el editor? Los cambios requieren guardar.')))return;
        const next=await api('record?id='+encodeURIComponent(issue.id)+(existing?'':'&create=1'));
        if(next.stage==='queued'||next.stage==='committed'||next.stale)throw new Error(t('This issue is locked. Refresh the catalog.','Este boletín está bloqueado.'));
        const files=Array.from($('[data-assets]').files),assets={};
        const missing=issue.paths.filter(path=>!catalog.media.includes(path)&&!catalog.peaks.includes(path));
        for(const path of missing){
          const matches=files.filter(f=>f.name===path.split('/').at(-1));
          if(matches.length!==1||matches[0].size>8388608)throw new Error(t('Select the missing file (up to 8 MB) — ','Falta el archivo — ')+path);
        }
        for(const path of missing){
          const file=files.find(f=>f.name===path.split('/').at(-1));
          const {image}=await client.request(endpoint+'upload'+(file.name.endsWith('.json')?'?peaks=1':'?digest=1'),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file});
          assets[path]=image;
        }
        replace(next);
        values={...row.base,...issue.values};delete values.body;
        if(missing.length)values.assets=assets;
        editor();
      }catch(error){
        if(!onUnauthorized(error))warn.textContent=contentMessage(error.message,spanish);
      }
    }
    if(op==='publish'&&!dirty()&&confirm(newFilm()?t('Publish both the English and Spanish pages?','¿Publicar las páginas en inglés y español?'):t('Queue this saved version for the public website?','¿Enviar esta versión guardada al sitio público?'))){
      await api('publish',{...payload(),key:$('dialog').dataset.key});
      await browse();
      notice(t('Queued. Reopen the entry to check its status.','En cola. Abre la entrada para consultar su estado.'));
    }
    if(['save','preview','language'].includes(op)){
      const invalid=$('.columns input:invalid');
      if(invalid){
        const parent=invalid.closest('details');
        if(parent)parent.open=true;
        invalid.reportValidity();return;
      }
    }
    if(op==='language'){filmLanguage=key;editor();$('[data-do="language:'+key+'"]').focus({preventScroll:true});}
    if(op==='untag'){set('tags',values.tags.filter(id=>id!==key));editor();$('[data-film-tags]').focus();}
    if(op==='custom-tag'){
      const input=$('[data-custom-tag]');
      input.value=input.value.trim().toLowerCase();
      if(!input.value||!input.reportValidity()){input.focus();return;}
      addTag(input.value);
    }
    if(op==='start-entry'){
      const input=$('[data-entry-title]');
      try{
        const initial=startEntry(kind,input.value);
        if(kind==='news'&&catalog.items.some(item=>item.kind==='news'&&contentSlug(item.title)===initial.id.split('/')[1])){
          throw new Error(t('That headline already has a page. Open it or choose a different headline.','Ese titular ya tiene una página. Ábrela o elige otro titular.'));
        }
        await entry(initial.id,true,initial.values);
      }catch(error){
        if(!onUnauthorized(error)&&$('[data-entry-error]')){
          $('[data-entry-error]').textContent=contentMessage(error.message,spanish);
          input.focus();
        }
      }
    }
    if(op==='create'){
      modal(labels[kind],`<section class="community-form">
        <label>${entryLabels[kind]}<input id="content-name" data-entry-title maxlength="200"></label>
        <p class="hint">${t('Filename','Archivo')} · <output for="content-name" data-filename></output></p>
        ${kind==='posts'?`<p class="hint">${t('The English title sets both web addresses. Add the Spanish title on the next screen.','El título en inglés fija ambas direcciones. Agrega el título en español en la siguiente pantalla.')}</p>`:''}
        <p role="alert" data-entry-error></p>${action('start-entry',t('Continue','Continuar'),primary)}</section>`,'entry-start');
      const input=$('[data-entry-title]');
      bindDerivedField(input,$('[data-filename]'),{derive:value=>{
        const slug=contentSlug(value.trim());
        return slug?slug+'.md':'—';
      }});
      input.oninput=()=>{$('[data-entry-error]').textContent='';};
      input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('[data-do=start-entry]').click();};
      input.focus();
    }
    if(op==='undo'){values=structuredClone(starting()?row.values:saved);editor();}
    if(op==='save'){
      const snapshot=structuredClone(values);
      const result=await api('save',payload());
      if(!closed){
        if(same(snapshot,values))replace(result);
        else {row=result;saved=snapshot;status();}
      }
    }
    if(op==='discard'&&confirm(t('Discard this draft?','¿Descartar el borrador?'))){
      await api('discard',payload());await browse();
    }
    if(op==='preview')await preview();
    if(op==='close')$('dialog').close();
    if(op==='phone'||op==='wide')$('iframe').style.width=op==='phone'?'390px':'100%';
    if(op==='pick'||op==='append')media(key,index,op==='append');
    if(op==='choose'){
      const file=catalog.media[key];
      set(pick.path,pick.append?[...(read(pick.path)||[]),file]:file);
      $('dialog').close();editor();
      $('[data-do^="'+(pick.append?'append:':'pick:')+pick.path+':"], [data-do="append:'+pick.path+'"]')?.focus();
    }
    if(op==='clear'){set(key,'');editor();$('[data-do^="pick:'+key+':"]')?.focus();}
    if(op.startsWith('credit-')){
      const at=editCredit(row,currentPage(),key,index,op);
      editor();
      const section=$('[data-credits="'+key+'"]');
      (section.querySelector('[data-credit="'+at+'"] input')||section.querySelector('[data-do="credit-add:'+key+'"]')).focus();
    }
    if(op==='add'){
      const list=[...(read(key)||[]),{}];
      set(key,list);editor();
      $('[data-row="'+key+'.'+(list.length-1)+'"] :is(input,textarea,button)')?.focus();
    }
    if(op==='up'||op==='remove'){
      const list=read(key),n=Number(index);
      if(op==='up')[list[n-1],list[n]]=[list[n],list[n-1]];else list.splice(n,1);
      if((key==='blocks'||key==='es.blocks')&&!list.length)delete currentPage().blocks;
      editor();
      const at=op==='up'?n-1:Math.min(n,list.length-1);
      ($('[data-row="'+key+'.'+at+'"] :is(input,textarea,button)')||$('[data-do="add:'+key+'"]')||
        $('[data-do="append:'+key+'"]')||$('[data-do=save]'))?.focus();
    }
  }
  function addTag(id){
    const tags=values.tags||[];
    if((id==='released'&&tags.includes('coming-soon'))||(id==='coming-soon'&&tags.includes('released'))){
      notice(t('Choose one release status.','Elige un solo estado de estreno.'));return;
    }
    if(!tags.includes(id))set('tags',[...tags,id]);
    editor();$('[data-film-tags]').focus({preventScroll:true});
  }
  panel.onclick=event=>{
    const btn=event.target.closest('[data-do]');
    if(btn)run(()=>dispatch(btn.dataset.do.split(':')));
  };
  panel.oninput=({target:el})=>{
    if(el.hasAttribute('data-film-tags')&&el.value){
      addTag(el.value);
    }
    if(el.dataset.part){
      editCredit(row,currentPage(),el.closest('[data-credits]').dataset.credits,el.closest('[data-credit]').dataset.credit,el.dataset.part,el.value);
      status();return;
    }
    const key=el.dataset.key;
    if(key&&key!=='directors')set(key,el.type==='date'&&el.value?el.value+el.dataset.time:el.type==='checkbox'?el.checked:el.type==='number'?(el.value?el.valueAsNumber:null):el.hasAttribute('data-list')?el.value.split(',').map(s=>s.trim()).filter(Boolean):el.value);
    if(el.dataset.set)set(el.dataset.set,Array.from(el.closest('fieldset').querySelectorAll('[data-set]:checked'),i=>i.value));
  };
  return {dirty,open:()=>run(()=>row?undefined:browse()),destroy(){
    closed=true;panel.onclick=panel.oninput=null;panel.replaceChildren();
  }};
}
