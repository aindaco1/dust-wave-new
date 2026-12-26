// Render plain text only. Preview uses a non-submitting container outside the editor.
export function renderForm(definition,copy,{preview=false}={}) {
  const prefix='field-'+crypto.randomUUID();
  const root=document.createElement(preview?'div':'form');
  root.className='dw-form';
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
  for (const field of definition.fields) {
    const item=append(root,'div','contact-form__item');
    const label=append(item,'label','contact-form__label',field.label+(field.required?' *':''));
    label.htmlFor=prefix+'-'+field.id;
    const multiline=field.type==='textarea';
    const input=append(item,multiline?'textarea':'input',multiline?'contact-form__textarea':'contact-form__input');
    if (!multiline) input.type=field.type;
    if (field.type==='email') input.inputMode='email';
    input.id=label.htmlFor;
    input.name=field.id;
    input.required=field.required;
    input.autocomplete=preview?'off':field.autocomplete;
    input.placeholder=field.placeholder;
    if (field.max>0) input.maxLength=field.max;
    if (field.help) append(item,'small','',field.help).id=input.id+'-help';
    const error=append(item,'small');
    error.id=input.id+'-error';
    error.dataset.fieldError='';
    input.setAttribute('aria-describedby',(field.help?input.id+'-help ':'')+error.id);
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
  const submit=append(actions,'button','button button--large border-color-white',definition.submit);
  submit.type=preview?'button':'submit';submit.disabled=true;
  return root;
}
