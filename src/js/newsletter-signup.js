// Shared by the general newsletter, its popup, and project mailing lists.
(() => {
  const version = new URL(document.currentScript.src || location.href).search;
  for (const form of document.querySelectorAll('[data-newsletter-signup]')) {
    const copy = JSON.parse(form.querySelector('[data-newsletter-copy]').textContent);
    const button = form.querySelector('[type="submit"]');
    const status = form.querySelector('[data-signup-status]');
    if (form.querySelector('[data-newsletter-verification]')) {
      const popup = form.closest('#popup');
      const retry = form.querySelector('[data-contact-retry]');
      // Keep the hidden popup idle. The challenge consumes a short-lived token.
      async function start() {
        retry.hidden = true;
        try {
          const module = new URL('/js/verified-form.js', location.href);
          module.search = version;
          const { initVerifiedForm } = await import(module.href);
          initVerifiedForm(form, { adapter: {
            action: 'newsletter', theme: popup ? 'light' : 'dark', successKey: 'success',
            copy: { ...copy, submit: button.value, sending: copy.submitting, sent: copy.success, deliveryUnknown: copy.error },
            validate: () => form.reportValidity(),
            send: (token, signal) => subscribe({ email: form.elements.email.value, token }, signal),
            error(response, result, show) {
              show(result?.code === 'unsubscribed' ? copy.unsubscribed :
                result?.code?.startsWith('challenge_') ? copy.verificationFailed : copy.error, 'error');
              status.focus({ preventScroll: true });
            },
            complete() {
              form.querySelector('.mc-field-group').hidden = true;
              form.querySelector('.optionalParent').hidden = true;
              subscribed();
            }
          } });
        } catch {
          status.textContent = copy.verificationFailed;
          retry.hidden = false;
          retry.addEventListener('click', start, { once: true });
        }
      }
      if (!popup || popup.classList.contains('show')) start();
      else {
        const observer = new MutationObserver(() => {
          if (!popup.classList.contains('show')) return;
          observer.disconnect();
          start();
        });
        observer.observe(popup, { attributes: true, attributeFilter: ['class'] });
      }
      continue;
    }
    function subscribed() {
      form.dispatchEvent(new CustomEvent('newsletter:subscribed', { bubbles: true }));
    }
    function subscribe(data, signal) {
      return fetch(form.dataset.endpoint || 'https://dustwave-newsletter.jogo.workers.dev', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data), credentials: 'omit', signal,
      });
    }

    // Project-specific signup keeps its separate consent and submission contract.
    const idle = button.textContent;
    let busy = false;
    button.disabled = false;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || !form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form));
      if (Object.hasOwn(data, 'consent')) data.consent = data.consent === 'on';
      const fields = [...form.querySelectorAll('input:not([type="submit"]), select, textarea')];
      busy = true;
      form.setAttribute('aria-busy', 'true');
      fields.forEach(field => { field.disabled = true; });
      button.disabled = true;
      button.textContent = copy.submitting;
      status.textContent = '';
      status.style.display = 'none';
      delete status.dataset.error;
      try {
        const response = await subscribe(data, AbortSignal.timeout(30000));
        const body = await response.json();
        if (!response.ok || !body.success) throw new Error(body.code || 'unavailable');
        status.textContent = copy.success;
        form.reset();
        subscribed();
      } catch (error) {
        status.dataset.error = 'true';
        status.textContent = error.message === 'unsubscribed' ? copy.unsubscribed : copy.error;
      } finally {
        busy = false;
        fields.forEach(field => { field.disabled = false; });
        button.disabled = false;
        form.removeAttribute('aria-busy');
        button.textContent = idle;
        status.style.display = 'block';
        status.focus({ preventScroll: true });
      }
    });
  }
})();
