import { initContactForm } from './contact-form.js';
import { renderForm } from './community/form-view.js';
import { validateAnswers } from './community/form-model.js';

const copy=JSON.parse(document.getElementById('contact-copy').textContent);
const language=document.documentElement.lang==='es'?'es':'en';

function simulatedChallenge() {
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
  const base='/api/community/v1/forms/slots/'+encodeURIComponent(slot.dataset.dwFormSlot);
  async function definition() {
    const response=await fetch(base+'?lang='+language,{credentials:'omit',signal:AbortSignal.timeout(10000)});
    if (!response.ok) throw new Error('unavailable');
    return response.json();
  }
  let destroy;
  function render(view,previous={}) {
    const form=renderForm(view,copy);
    form.noValidate=true; // Use the shared field checks and linked error summary.
    const localized={...copy,submit:view.submit,sent:view.sent};
    const status=form.querySelector('[role=status]');
    const fields=view.fields;
    const control=field=>form.elements.namedItem(field.id);
    const answers=()=>Object.fromEntries(fields.map(field=>[field.id,control(field).value]));
    let submissionKey, lastAnswers;
    function errors(invalid) {
      status.textContent=invalid.length?copy.formInvalid:'';
      for (const field of fields) {
        const input=control(field), bad=invalid.includes(field.id);
        const item=input.closest('.contact-form__item');
        item.classList.toggle('contact-form__item--error',bad);
        input.setAttribute('aria-invalid',String(bad));
        item.querySelector('[data-field-error]').textContent=bad?copy.formInvalidField:'';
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
        if (previous.fields.some(old=>old.id===field.id && old.type===field.type)) control(field).value=previous.answers[field.id];
      }
      const update=document.createElement('p');
      update.className='contact-form__item';
      update.textContent=copy.formUpdated;
      update.tabIndex=-1;
      form.prepend(update);
    }
    const adapter={
      action:view.action,copy:localized,
      validate(){return errors(validateAnswers(fields,answers()).invalid);},
      send(token,signal) {
        const values=answers(), snapshot=JSON.stringify(values);
        if (lastAnswers!==snapshot) submissionKey=crypto.randomUUID();
        lastAnswers=snapshot;
        return fetch(base+'/submissions',{method:'POST',credentials:'omit',signal,
          headers:{'Content-Type':'application/json'},body:JSON.stringify({
            id:view.id,version:view.version,language,submissionKey,answers:values,token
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
    destroy=initContactForm(form,{adapter,...(local?{loadChallenge:simulatedChallenge}:{})});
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
