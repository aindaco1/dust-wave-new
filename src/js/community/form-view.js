// Render plain text only. Preview uses a non-submitting container outside the editor.
export function renderForm(definition,copy,{preview=false,slot=''}={}) {
  const prefix='field-'+crypto.randomUUID();
  const root=document.createElement(preview?'div':'form');
  const branded=slot==='branded-content';
  root.className='dw-form'+(branded?' branded-content-form':'');
  if (!preview) root.method='post';
  function append(parent,tag,className,text) {
    const element=document.createElement(tag);
    if (className) element.className=className;
    if (text) element.textContent=text;
    parent.append(element);
    return element;
  }
  for (const key of ['title','intro']) {
    if (definition[key]) append(root,key==='title'?'h2':'p','contact-form__item',definition[key]);
  }
  if (branded && !preview) {
    const trap=append(root,'label','branded-content-form__trap',copy.formTrap);
    trap.setAttribute('aria-hidden','true');
    const input=append(trap,'input');
    input.name='_gotcha';input.tabIndex=-1;input.autocomplete='off';
  }
  for (const field of definition.fields) {
    const multi=field.type==='multi', agreement=field.type==='checkbox', menu=field.type==='select';
    const item=append(root,multi?'fieldset':'div','contact-form__item');
    item.dataset.field=field.id;
    const base=prefix+'-'+field.id;
    const title=field.label+(field.required?' *':'');
    const controls=[];
    if (multi) {
      append(item,'legend','',title);
      for (const option of field.options) {
        const row=append(item,'div','form-choice');
        const input=append(row,'input');
        input.type='checkbox';input.id=base+'-'+option.id;input.value=option.id;
        append(row,'label','',option.label).htmlFor=input.id;
        if (option.help) append(row,'p','survey__help',option.help).id=input.id+'-help';
        controls.push(input);
      }
    } else if (agreement) {
      const label=append(item,'label',branded?'branded-content-form__agreement':'form-choice');
      const input=append(label,'input');
      input.id=base;input.type='checkbox';input.value='yes';
      append(label,'span','',title);controls.push(input);
    } else {
      if (branded) item.classList.add('branded-content-form__field');
      const multiline=field.type==='textarea';
      const label=append(item,'label','contact-form__label',title);
      label.htmlFor=base;
      const input=append(item,multiline?'textarea':menu?'select':'input',
        branded?'':multiline?'contact-form__textarea':'contact-form__input');
      input.id=base;
      if (menu) {
        input.add(new Option(field.placeholder || '—',''));
        for (const option of field.options) input.add(new Option(option.label,option.id));
      } else {
        if (!multiline) input.type=field.type;
        if (['email','url'].includes(field.type)) input.inputMode=field.type;
        input.placeholder=field.placeholder;
        if (field.max>0) input.maxLength=field.max;
      }
      input.autocomplete=preview?'off':field.autocomplete;
      controls.push(input);
    }
    if (field.help) append(item,'small','',field.help).id=base+'-help';
    const error=append(item,'small');
    error.id=base+'-error';error.dataset.fieldError='';
    for (const input of controls) {
      input.name=field.id;
      if (!multi) input.required=field.required;
      if (preview) input.disabled=true;
      const hints=[error.id];
      if (field.help) hints.push(base+'-help');
      if (multi && input.parentElement.querySelector('.survey__help')) hints.push(input.id+'-help');
      input.setAttribute('aria-describedby',hints.join(' '));
    }
  }
  if (definition.privacy) append(root,'p','contact-form__item small',definition.privacy);
  const challenge=append(root,'div','contact-form__verification');
  challenge.dataset.contactChallenge='';
  challenge.dataset.sitekey=definition.siteKey || '';
  const status=append(root,'p','contact-form__status small');
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  status.tabIndex=-1;
  const retry=append(root,'button','button border-color-white',copy.retryVerification);
  retry.type='button';retry.hidden=true;retry.dataset.contactRetry='';
  const actions=append(root,'div','contact-form__item contact-form__submit');
  const submit=append(actions,'button',branded?'branded-content-button branded-content-button--primary branded-content-form__submit':'button button--large border-color-white',definition.submit);
  submit.type=preview?'button':'submit';submit.disabled=true;
  return root;
}
