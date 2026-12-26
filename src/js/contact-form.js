import { initVerifiedForm } from './verified-form.js';

// Static Formspree rollback path. Snapshot before the shared lifecycle disables controls.
export function initContactForm(form, { loadChallenge, fetchImpl = fetch } = {}) {
  const copy=JSON.parse(form.ownerDocument.getElementById('contact-copy').textContent);
  let body;
  return initVerifiedForm(form,{loadChallenge,adapter:{
    copy,action:'contact',
    validate(){
      if (!form.reportValidity()) return false;
      body=new FormData(form);
      return true;
    },
    send(token,signal){
      body.set('cf-turnstile-response',token);
      return fetchImpl(form.action,{method:'POST',body,headers:{Accept:'application/json'},credentials:'omit',signal});
    },
    error(response,result,show){
      const captchaError=Array.isArray(result?.errors) && result.errors.some(error=>
        /captcha|turnstile/i.test(`${error?.code || ''} ${error?.field || ''}`));
      show(response.status===429?copy.rateLimited:captchaError?copy.verificationFailed:copy.sendFailed,'error');
    }
  }});
}

const form = document.getElementById('contact-form');
if (form) initContactForm(form);
