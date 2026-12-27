import { createEmailList } from '../dust-wave-admin-shell/email-list.js';
import { recipientAddress, recipientLimit, normalizeRecipients } from '../../../shared/dust-wave-platform/packages/form-core/src/contract.js';
import { client, copy, language, errorText, el, button } from './common.js';
import { placements, pagePath, displayAnswer } from './placements.js';
import { blankForm, newOption, newField, localizeForm, definitionIssues, limits, languages, maxFields } from './form-model.js';
import { renderForm } from './form-view.js';

const ui=copy.formUI;
const api='/admin/forms';
const date=value=>new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
const actions=(...children)=>group('community-admin__actions',...children);
const toolbar=(...children)=>group('community-admin__toolbar',...children);
const primary={class:'community-admin__primary'};
const danger={class:'community-admin__danger'};
function group(className,...children) {
  const node=el('div','',{class:className});
  node.append(...children);
  return node;
}
function select(label,options,value,change) {
  const node=el('select','',{'aria-label':label});
  for (const [key,text] of options) node.append(new Option(text,key));
  node.value=value;
  node.onchange=()=>change(node.value);
  return node;
}
function labelled(title,control) {
  const label=el('label',title);
  label.append(control);return label;
}
function checkbox(text,checked,change) {
  const label=el('label','',{class:'community-checkbox'});
  const control=el('input','',{type:'checkbox'});
  control.checked=checked;
  control.onchange=()=>change(control.checked);
  label.append(control,el('span',text));return label;
}
function tabs(options,current,change) {
  const buttons=options.map(([key,text])=>button(text,()=>{
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(options[i][0]===key)));
    change(key);
  },{'aria-pressed':String(current===key)}));
  return group('form-modes',...buttons);
}

export function mountForms(root,{confirmation,onUnauthorized,confirmDiscard}) {
  const page=group('forms-page'), notice=el('p','',{role:'status',tabindex:'-1'});
  root.replaceChildren(notice,page);
  let active=true, busy=false, dirty=false, mode='list', local=false;
  async function run(task) {
    if (!active || busy) return;
    busy=true;page.inert=true;notice.textContent=copy.loading;
    try {
      const message=await task();
      notice.textContent=message||'';
    } catch(error) {
      if (active && !onUnauthorized(error)) {
        notice.textContent=ui[error.code]||errorText(error);
        notice.focus();
      }
    } finally { busy=false;page.inert=false; }
  }
  const confirm=async(title,description,items=[])=>(
    await confirmation.open({title,description,items,confirmLabel:copy.confirm})).confirmed && active;
  const canLeave=()=>!dirty||confirmDiscard();
  const post=(path,body)=>client.request(path,{method:'POST',body});
  const back=()=>button('← '+ui.back,()=>{if(canLeave())void run(list);});

  async function list() {
    const data=await client.request(api);
    if(!active)return;
    local=data.local;dirty=false;mode='list';
    const start=draft=>editor({draft:{...draft,recipients:[...(data.defaultRecipients||[])]}});
    const create=button(ui.new,()=>start(blankForm()),primary);
    const starter=button(ui.starter,()=>start(JSON.parse(document.getElementById('contact-starter').textContent)));
    const templates=JSON.parse(document.getElementById('form-starters')?.textContent||'{}');
    const choices=Object.entries(templates).map(([slot,draft])=>
      button(ui.template+' · '+ui[slot],()=>start(structuredClone(draft))));
    page.replaceChildren(toolbar(el('h2',ui.forms),actions(starter,...choices,create)));
    if(local)page.append(el('p',ui.local,{class:'form-local'}));
    if(!data.forms.length)page.append(el('p',ui.noForms));
    for(const row of data.forms) {
      const path=api+'/'+row.id;
      const open=()=>run(async()=>editor(await client.request(path)));
      const duplicate=()=>run(async()=>{
        const {draft}=await client.request(path);
        draft.name=draft.name.slice(0,68)+' ('+ui.copySuffix+')';
        draft.fields=draft.fields.map(f=>({...f,id:newField().id}));
        draft.recipients=[];draft.replyTo='';draft.include=[];
        editor({draft});
      });
      const state=el('span',ui[row.state],{class:'community-admin-card__status','data-status':row.state==='live'?'published':row.state});
      const title=group('form-name',el('h3',row.name),state);
      const info=[ui[row.slots]||ui.unplaced, row.total+' '+ui.entries,row.unread+' '+ui.unread];
      if(row.queued)info.push(ui.pending+' · '+row.queued);
      if(row.issues)info.push(ui.uncertain+' · '+row.issues);
      const details=group('form-info',title,el('p',info.join('  ·  '),{class:'community-admin-card__meta'}));
      if(row.slots && row.state==='live')details.append(pageLink(row.slots));
      page.append(group('community-admin-card form-row',details,actions(
        button(ui.edit,open,primary),button(ui.inbox,()=>run(()=>inbox(row))),button(ui.copy,duplicate)
      )));
    }
  }

  function pageLink(slot) {
    return actions(...languages.map(lang=>{
      const text=lang.toUpperCase()+' ↗';
      const link=el('a','',{href:pagePath(slot,lang),target:'_blank',rel:'noopener','aria-label':ui.open+' · '+text});
      link.append(el('span',ui.open+' · '),text);
      return link;
    }));
  }

  function editor(record) {
    if(!active)return;
    mode='editor';dirty=false;
    const {draft,id,revision,live,state,versions=[],slots=[]}=record;
    const path=api+'/'+id;
    const available=slots.filter(s=>Object.hasOwn(placements,s.name));
    const original=available.find(s=>s.form_id===id);
    let slot=record.pending===undefined?original:available.find(s=>s.name===record.pending);
    let previewLanguage=language, expanded=null;
    const revisionLabel=live?ui.version+' '+live+' · '+ui[state]:ui.draft;
    const status=el('span',revisionLabel,{class:'form-revision'});
    const snapshot=()=>JSON.stringify({...draft,include:[...draft.include].sort()});
    const baseline=snapshot();
    const heading=el('h2',draft.name||ui.new);
    const left=group('form-settings community-form');
    const sample=group('form-sample');
    const preview=group('form-preview');
    const save=button(ui.save,()=>persist('save'),primary);
    const publish=button(ui.publish,()=>persist('publish'),primary);
    const discard=button(ui.discard,()=>{if(canLeave())void run(async()=>editor(await client.request(path)));});
    const header=actions(save);
    if(id)header.append(publish,discard);
    const redraw=()=>{
      const localized=localizeForm(draft,previewLanguage);
      sample.lang=previewLanguage;
      sample.classList.toggle('survey',slot?.name==='survey');
      sample.replaceChildren(renderForm(localized,{},{preview:true,slot:slot?.name}));
      sample.querySelectorAll('input,textarea').forEach(field=>field.readOnly=true);
    };
    function changed() {
      dirty=snapshot()!==baseline;
      save.disabled=Boolean(id)&&!dirty;
      discard.hidden=!dirty;
      status.textContent=dirty?ui.unsaved:revisionLabel;
      heading.textContent=draft.name||ui.new;
      redraw();
    }
    function input(parent,key,title,max,multi=false) {
      const node=el(multi?'textarea':'input');
      node.maxLength=max;
      node.value=parent[key];
      node.oninput=()=>{parent[key]=node.value;changed();};
      return labelled(title,node);
    }
    function pair(parent,key,max,multi=false) {
      return group('form-pair',...languages.map(lang=>input(parent[key],lang,ui[key]+' · '+lang.toUpperCase(),max,multi)));
    }
    function persist(action,extra={}) {
      void run(async()=>{
        if (action!=='save' && action!=='publish' && dirty) return ui.saveFirst;
        const publishing=action==='publish';
        if (publishing || action==='save') {
          const addresses=left.querySelector('.admin-email-list');
          if (addresses && !addresses.validate()) {notice.focus();return ui.form_recipient;}
          const recipients=normalizeRecipients(draft.recipients);
          if (!recipients) {notice.focus();return ui.form_recipient;}
          draft.recipients=recipients;
          const issues=definitionIssues(draft,publishing);
          if (issues.length) { notice.focus();return issues.map(key=>ui[key]).join(' '); }
        }
        if (publishing) {
          const replacing=slot?.form_id && slot.form_id!==id;
          const target=slot?ui[slot.name]:ui.unplaced;
          const review=[target, ...draft.fields.map(f=>f.label[language]+(f.required?' *':'')),
            ui.notifications+' · '+(draft.recipients.join(', ')||ui.none)];
          if (!await confirm(ui.publish,ui.publishConfirm+(original && slot!==original?' '+ui.release:'')+(replacing?' '+ui.replace+' '+slot.form_name:''),review)) return;
        }
        if (['archive','pause','restore'].includes(action) && !await confirm(ui[action],ui[action+'Hint']||draft.name)) return;
        const body={action,revision,...extra};
        if (action==='save'||publishing)body.draft=draft;
        if (publishing && slot) {body.slot=slot.name;body.slotRevision=slot.revision;}
        if (publishing && original && slot!==original) body.release={name:original.name,revision:original.revision};
        const pending=slot?.name||'';
        const saved=await post(id?path:api,body);
        if (!active)return;
        const detail=await client.request(api+'/'+saved.id);
        if(action==='save' && id && slot!==original) detail.pending=pending;
        editor(detail);
        root.scrollIntoView({block:'start'});
        return publishing?ui.published:action==='save'||action==='restore'?ui.saved:ui.updated;
      });
    }
    function setIncluded(key,value,checked) {
      const items=new Set(draft[key]);
      if (checked)items.add(value);else items.delete(value);
      draft[key]=[...items];changed();
    }
    function showFields(focus) {
      left.replaceChildren();
      const add=button('+ '+ui.add,()=>{
        const field=newField();
        draft.fields.push(field);expanded=field.id;changed();showFields(field.id);
      });
      add.disabled=draft.fields.length>=maxFields;
      left.append(toolbar(el('h3',ui.fields),add));
      draft.fields.forEach((field,index)=>{
        const section=el('details','',{class:'form-field','data-id':field.id});
        const summary=el('summary');
        function title(){summary.textContent=(index+1)+'. '+(field.label[language]||ui.newField)+(field.required?' *':'')+(field.label[language]===ui[field.type]?'':'  ·  '+ui[field.type]);}
        title();section.open=expanded===field.id;
        section.ontoggle=()=>{if(section.open)expanded=field.id;};
        section.append(summary);left.append(section);
        function update(focusId) {expanded=focusId;changed();showFields(focusId);}
        function move(delta) {
          draft.fields.splice(index,1);
          draft.fields.splice(index+delta,0,field);update(field.id);
        }
        const up=button('↑',()=>move(-1),{'aria-label':ui.moveUp});
        const down=button('↓',()=>move(1),{'aria-label':ui.moveDown});
        up.disabled=index===0;down.disabled=index===draft.fields.length-1;
        const duplicate=button(ui.copy,()=>{
          const next={...structuredClone(field),id:newField().id};
          for(const option of next.options||[])option.id=newOption().id;
          draft.fields.splice(index+1,0,next);update(next.id);
        });
        duplicate.disabled=add.disabled;
        function detach() {
          if(draft.replyTo===field.id)draft.replyTo='';
          draft.include=draft.include.filter(id=>id!==field.id);
        }
        const remove=button(ui.remove,async()=>{
          if(!await confirm(ui.remove,field.label[language]||ui.newField))return;
          detach();draft.fields.splice(index,1);update(draft.fields[index]?.id||draft.fields.at(-1)?.id);
        },danger);
        const kind=select(ui.type,Object.keys(limits).map(k=>[k,ui[k]]),field.type,type=>{
          detach();const fresh=newField(type);
          draft.schema=2;
          delete field.options;
          Object.assign(field,fresh,{label:field.label,help:field.help,required:field.required});
          update(field.id);
        });
        const maximum=el('input','',{type:'number',min:'1',max:limits[field.type]});
        maximum.value=field.max;
        maximum.oninput=()=>{field.max=Number(maximum.value);changed();};
        const auto=select(ui.autocomplete,['off','email','name','organization','tel','url'].map(k=>[k,ui[k]]),field.autocomplete,
          key=>{field.autocomplete=key;changed();});
        const typed=!field.options && field.type!=='checkbox';
        const types=group('form-pair',labelled(ui.type,kind));
        if (typed) types.append(labelled(ui.max,maximum));
        section.append(pair(field,'label',140),types,checkbox(ui.required,field.required,checked=>{
          field.required=checked;title();changed();
        }));
        if (typed || field.type==='select') section.append(pair(field,'placeholder',160));
        section.append(pair(field,'help',400,true));
        if (typed) section.append(labelled(ui.autocomplete,auto));
        if (field.options) {
          field.options.forEach((option,i)=>{
            const row=el('fieldset');
            const removeChoice=button(ui.remove,async()=>{
              if (!await confirm(ui.remove,option.label[language]||ui.choice)) return;
              field.options.splice(i,1);update(field.id);
            },danger);
            removeChoice.setAttribute('aria-label',ui.remove+' · '+ui.choice+' '+(i+1)+' · '+(field.label[language]||ui.newField));
            row.append(el('legend',ui.choice+' '+(i+1)),pair(option,'label',160));
            if(field.type==='multi')row.append(pair(option,'help',400,true));
            row.append(removeChoice);
            section.append(row);
          });
          const addChoice=button('+ '+ui.addChoice,()=>{field.options.push(newOption());update(field.id);});
          addChoice.disabled=field.options.length>=40;
          section.append(addChoice);
        }
        for(const [control,label] of [[up,ui.moveUp],[down,ui.moveDown],[duplicate,ui.copy],[remove,ui.remove]]){
          control.setAttribute('aria-label',label+' · '+(index+1)+' · '+(field.label[language]||ui.newField));
        }
        section.append(checkbox(ui.include,draft.include.includes(field.id),yes=>setIncluded('include',field.id,yes)),
          actions(up,down,duplicate,remove));
        section.addEventListener('input',title);
      });
      if(focus)left.querySelector(`[data-id="${focus}"] summary`)?.focus();
      else if(!draft.fields.length)add.focus();
    }
    function settings() {
      left.replaceChildren(input(draft,'name',ui.formName,80),pair(draft,'title',140),pair(draft,'intro',1000,true),
        pair(draft,'privacy',1000,true),pair(draft,'submit',60),pair(draft,'sent',1000,true));
      left.append(createEmailList(document,{
        id:'form-recipients', label:ui.notifications, hint:ui.notifyHint, error:ui.form_recipient,
        removeLabel:address=>ui.remove+' '+address, values:draft.recipients, limit:recipientLimit,
        normalize:recipientAddress, onChange:addresses=>{draft.recipients=addresses;changed();}
      }));
      const choices=draft.fields.filter(f=>f.type==='email').map(f=>[f.id,f.label[language]||ui.email]);
      left.append(labelled(ui.replyTo,select(ui.replyTo,[['',ui.off],...choices],draft.replyTo,key=>{draft.replyTo=key;changed();})));
    }
    function history() {
      left.replaceChildren(el('h3',ui.history));
      for(const row of versions)left.append(group('form-row',el('p',ui.version+' '+row.version+' · '+date(row.created)),
        button(ui.restore,()=>persist('restore',{version:row.version}))));
      const lifecycle=actions();
      if(state==='live')lifecycle.append(button(ui.pause,()=>persist('pause')));
      if(state==='paused')lifecycle.append(button(ui.resume,()=>persist('resume')));
      if(state!=='archived')lifecycle.append(button(ui.archive,()=>persist('archive'),danger));
      left.append(lifecycle);
    }
    const panes={fields:()=>showFields(),settings,...(id?{history}:{})};
    const start=id?'fields':'settings';
    const menu=tabs(Object.keys(panes).map(k=>[k,ui[k]]),start,k=>panes[k]());
    const languagesMenu=tabs([['en','EN'],['es','ES']],language,lang=>{previewLanguage=lang;redraw();});
    const widths=tabs([['desktop',ui.desktop],['phone',ui.phone]],'desktop',key=>sample.classList.toggle('is-phone',key==='phone'));
    preview.append(toolbar(el('h3',ui.preview),actions(languagesMenu,widths)),el('p',ui.previewHint),sample);
    const placement=group("community-form form-placement");
    if(available.length){
      const links=actions();
      const refresh=()=>links.replaceChildren(...(slot?[pageLink(slot.name)]:[]));
      const picker=select(ui.placement,[['',ui.unplaced],...available.map(s=>[s.name,ui[s.name]])],
        slot?.name||'',key=>{
          slot=available.find(s=>s.name===key);
          refresh();redraw();
          if (slot!==original) notice.textContent=ui.publishConfirm;
          else notice.textContent='';
        });
      refresh();
      placement.append(labelled(ui.placement,picker),links);
    }
    discard.hidden=true;save.disabled=Boolean(id);
    page.replaceChildren(group('form-heading',back(),heading,status,header),
      group('form-options',menu,placement),group('form-columns',left,preview));
    panes[start]();redraw();
  }
  async function inbox(row,filter={},cursor='') {
    mode='inbox';
    const path=api+'/'+row.id+'/entries';
    const params=new URLSearchParams();
    if(filter.status)params.set('status',filter.status);
    if(cursor)params.set('cursor',cursor);
    for(const key of ['from','until'])if(filter[key]){
      const day=new Date(filter[key]+'T00:00:00');
      if(key==='until')day.setDate(day.getDate()+1);
      params.set(key,String(day.getTime()));
    }
    const {entries,next}=await client.request(path+'?'+params);
    if(!active)return;
    function reload(){return inbox(row,filter);}
    const labels={new:ui.newEntry,read:ui.read,spam:ui.spam,archived:ui.archived};
    const filters=group('form-filters community-form',labelled(ui.inbox,select(ui.all,[['',ui.all],...Object.entries(labels)],
      filter.status||'',value=>{filter.status=value;void run(reload);})));
    for(const key of ['from','until']){
      const control=el('input','',{type:'date'});
      control.value=filter[key]||'';
      control.onchange=()=>{filter[key]=control.value;void run(reload);};
      filters.append(labelled(ui[key],control));
    }
    page.replaceChildren(toolbar(back(),el('p',ui.retention)),el('h2',row.name+' · '+ui.inbox),filters);
    if(local)page.append(el('p',ui.local,{class:'form-local'}));
    if(!entries.length)page.append(el('p',ui.empty));
    for (const item of entries) {
      const entryPath=path+'/'+item.id;
      const open=()=>run(async()=>{
        const entry=await client.request(entryPath);
        if(!active)return;
        const details=group('form-entry');
        const fields=el('dl');
        for(const field of entry.fields)fields.append(el('dt',field.label),el('dd',displayAnswer(field,entry.answers[field.id],entry.language)));
        details.append(el('p',ui[entry.slot]),fields);
        if(entry.report) {
          const report=el('details');
          report.append(el('summary',ui.report),el('pre',JSON.stringify(entry.report,null,2)));
          details.append(report);
        }
        const controls=actions();
        const address=entry.answers[entry.replyTo];
        if(address)controls.append(el('a',ui.reply,{href:'mailto:'+encodeURIComponent(address).replace('%40','@')}));
        for(const [status,label] of [...Object.entries(labels),['delete',ui.delete]]){
          if(status===entry.status)continue;
          controls.append(button(label,()=>run(async()=>{
            if(status==='delete'&&!await confirm(ui.delete,ui.deleteConfirm))return;
            await post(entryPath,{status});await reload();
          }),status==='delete'?danger:{}));
        }
        details.append(el('h3',ui.delivery));
        if(!entry.mail.length)details.append(el('p',ui.none));
        for(const job of entry.mail){
          details.append(el('p',job.recipient+' · '+ui[job.status]));
          if(local && job.preview) {
            const disclosure=el('details');
            disclosure.append(el('summary',ui.testNotice),el('pre',job.preview));
            details.append(disclosure);
          }
        }
        page.replaceChildren(toolbar(button('← '+ui.inbox,()=>run(reload)),el('span',ui.version+' '+entry.version)),
          el('h2',row.name+' · '+date(entry.created)),el('p',entry.id),details,controls);
      });
      const delivery=item.mail?.split(',').map(key=>ui[key]).join(', ');
      const meta=[labels[item.status],item.language.toUpperCase(),delivery].filter(Boolean).join(' · ');
      page.append(group('community-admin-card form-row',button(date(item.created)+' · '+item.id.slice(0,8),open),el('span',meta)));
    }
    if(cursor)page.append(button(ui.inbox,()=>run(reload)));
    if(next)page.append(button(ui.more,()=>run(()=>inbox(row,filter,next))));
  }

  return {
    open:()=>mode==='list'?run(list):undefined,
    dirty:()=>dirty||busy,
    destroy(){active=false;page.replaceChildren();root.replaceChildren();}
  };
}
