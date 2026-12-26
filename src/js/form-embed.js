import { initVerifiedForm } from './verified-form.js';
import { renderForm } from './community/form-view.js';
import { validateAnswers } from './community/form-model.js';

const language=document.documentElement.lang==='es'?'es':'en';

function simulatedChallenge(copy) {
  let ready;
  return {
    render(container,options) {
      container.textContent=copy.formLocal;
      ready=()=>options.callback('local');
      queueMicrotask(ready);
      return 0;
    },
    reset(){ queueMicrotask(ready); },
    remove(){}
  };
}

export async function mountForm(slot) {
  const messages=slot.nextElementSibling?.matches('[data-form-copy]')?slot.nextElementSibling:document.querySelector('[data-form-copy]');
  const copy=JSON.parse(messages.textContent);
  const base='/api/community/v1/forms/slots/'+encodeURIComponent(slot.dataset.dwFormSlot);
  async function definition() {
    const response=await fetch(base+'?lang='+language,{credentials:'omit',signal:AbortSignal.timeout(10000)});
    if (!response.ok) throw new Error('unavailable');
    return response.json();
  }
  let destroy;
  function render(view,previous={}) {
    const form=renderForm(view,copy,{slot:slot.dataset.dwFormSlot});
    form.noValidate=true; // Use the shared field checks and linked error summary.
    const localized={...copy,submit:view.submit,sent:view.sent};
    if (slot.dataset.dwFormSlot==='branded-content') {
      const confirmation=document.querySelector('[data-branded-form-success]');
      if (confirmation) confirmation.textContent=view.sent;
    }
    const status=form.querySelector('[role=status]');
    const fields=view.fields;
    const controls=field=>[...form.querySelectorAll('[name="'+field.id+'"]')];
    function read(field) {
      const inputs=controls(field);
      if (field.type==='multi') return inputs.filter(e=>e.checked).map(e=>e.value);
      if (field.type==='checkbox') return inputs[0].checked?'yes':'';
      return inputs[0].value;
    }
    const answers=()=>Object.fromEntries(fields.map(field=>[field.id,read(field)]));
    let submissionKey, lastAnswers;
    function errors(invalid) {
      status.textContent=invalid.length?copy.formInvalid:'';
      for (const field of fields) {
        const [input]=controls(field), bad=invalid.includes(field.id);
        const item=input.closest('.contact-form__item');
        item.classList.toggle('contact-form__item--error',bad);
        controls(field).forEach(control=>control.setAttribute('aria-invalid',String(bad)));
        const problem={url:copy.urlError,select:copy.choiceError,multi:copy.choiceError,checkbox:copy.agreementError};
        item.querySelector('[data-field-error]').textContent=bad?(problem[field.type]||copy.formInvalidField):'';
        if (bad) {
          const link=document.createElement('a');
          link.textContent=field.label;
          link.href='#'+input.id;
          status.append(' ',link);
        }
      }
      if (invalid.length) status.focus();
      return !invalid.length;
    }
    if (previous.fields) {
      for (const field of fields) {
        const old=previous.fields.find(old=>old.id===field.id && old.type===field.type);
        if (!old) continue;
        const inputs=controls(field),value=previous.answers[field.id];
        if (field.type==='checkbox') {
          inputs[0].checked=value==='yes' && old.label===field.label && old.help===field.help && old.required===field.required;
        } else if (field.type==='multi') {
          inputs.forEach(input=>{input.checked=value.includes(input.value);});
        } else if (field.type!=='select' || field.options.some(o=>o.id===value)) inputs[0].value=value;
      }
      const update=document.createElement('p');
      update.className='contact-form__item';
      update.textContent=copy.formUpdated;
      update.tabIndex=-1;
      form.prepend(update);
    }
    const adapter={
      action:view.action,copy:localized,
      complete(){
        if (view.completion) location.assign(view.completion);
      },
      validate(){return errors(validateAnswers(fields,answers()).invalid);},
      send(token,signal) {
        const values=answers(), snapshot=JSON.stringify(values);
        if (lastAnswers!==snapshot) submissionKey=crypto.randomUUID();
        lastAnswers=snapshot;
        return fetch(base+'/submissions',{method:'POST',credentials:'omit',signal,
          headers:{'Content-Type':'application/json'},body:JSON.stringify({
            id:view.id,version:view.version,language,submissionKey,answers:values,token,companyUrl:form.elements.namedItem("_gotcha")?.value
          })});
      },
      async error(response,result,show) {
        if (response.status===409 && result?.error==='form_changed') {
          try {
            const next=await definition();
            if (view.id===next.id) return render(next,{fields,answers:answers()});
            show(copy.formReplaced,'error');
          } catch { show(copy.formOffline,'error'); }
          return;
        }
        if (result?.fields?.length) { errors(result.fields);return; }
        const error=String(result?.error || '');
        show(response.status===429?copy.rateLimited:response.status===413?copy.formLarge:
          error.startsWith('challenge_')?copy.verificationFailed:response.status===410?copy.formOffline:
          response.status>=500?copy.deliveryUnknown:copy.sendFailed,'error');
      }
    };
    destroy?.();
    slot.replaceChildren(form);
    const local=view.simulate && ['localhost','127.0.0.1'].includes(location.hostname);
    destroy=initVerifiedForm(form,{adapter,...(local?{loadChallenge:()=>simulatedChallenge(copy)}:{})});
    if (previous.fields) form.firstElementChild.focus();
  }
  try { render(await definition()); }
  catch {
    const retry=document.createElement('button');
    retry.className='button';retry.type='button';retry.textContent=copy.formRetry;
    retry.onclick=()=>{retry.disabled=true;void mountForm(slot);};
    slot.replaceChildren(copy.formOffline,' ',retry);
  }
}
document.querySelectorAll('[data-dw-form-slot]').forEach(slot=>void mountForm(slot));
