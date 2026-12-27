import { AdminApiClient } from './dust-wave-admin-shell/api-client.js?v=0.34.0';
import { PasswordlessAdminSession } from './dust-wave-admin-shell/passwordless-session.js?v=0.34.0';

// A workspace restores only its own session. Contact the other service on an
// explicit switch, pairing or sign-out. In particular, a Podcast restore rotates CSRF.
export function mountDashboard({ client, session, logout, status }) {
  const bar = document.querySelector('.dw-bar');
  const workspace = bar?.dataset.workspace;
  const podcasts = workspace === 'podcastAdmin';
  const pilot = podcasts && bar.dataset.pilot === 'true';
  const es = document.documentElement.lang === 'es';
  const local = (en, spanish) => es ? spanish : en;
  const otherClient = new AdminApiClient(podcasts
    ? { baseUrl: '/api/community/v1' }
    : { baseUrl: bar?.dataset.podcastOrigin || '/v1', csrfHeader: 'x-podcast-csrf' });
  const other = new PasswordlessAdminSession({
    client: otherClient, endpoints: podcasts ? { session:'/admin/session', logout:'/admin/logout' } : undefined
  });
  const account = document.createElement('div');
  account.className = 'dw-account';
  if (bar) {
    logout.textContent = local('Sign out here','Salir aquí');
    logout.before(account);
    account.append(logout);
  }
  function button(label, handler) {
    const node = document.createElement('button');
    node.type = 'button';
    node.hidden = true;
    node.textContent = label;
    node.addEventListener('click',handler);
    account.append(node);
    return node;
  }
  let all = false;
  // Route both choices through the workspace's existing draft guard.
  const both = button(local('Sign out of both','Salir de ambas'),()=>{
    all = true;
    try { logout.click(); } finally { all = false; }
  });
  const link = button('', async()=>{
    const unlink = link.dataset.linked === 'true';
    if (unlink && !window.confirm(local(
      'Disconnect Community and end linked Podcast sessions?',
      '¿Desvincular Comunidad y cerrar las sesiones vinculadas de Podcasts?'
    ))) return;
    link.disabled = true;
    try {
      const result = unlink ? await post('unlink') : await handoff('link');
      if (!result) return;
      setLink(result.linked);
      status.textContent = result.linked ? local('Accounts linked.', 'Cuentas vinculadas.') :
        local('Accounts disconnected.', 'Cuentas desvinculadas.');
    } catch {
      status.textContent = local('Sign in directly to both workspaces within 15 minutes and try again.',
        'Inicia sesión directamente en ambas áreas en un plazo de 15 minutos e inténtalo de nuevo.');
    } finally { link.disabled = false; }
  });
  function setLink(linked) {
    link.dataset.linked = String(linked);
    link.textContent = linked ? local('Disconnect Community','Desvincular Comunidad') :
      local('Link Community login','Vincular Comunidad');
  }
  function post(operation,body={}) {
    return client.request('/v1/admin/community/'+operation,{method:'POST',body});
  }
  async function handoff(purpose) {
    const source = await other.restore();
    if (!source.podcastPilot) throw new Error('link_unavailable');
    if (purpose === 'link' && !window.confirm(local(
      `Use ${source.email} to access your existing Podcasts account?`,
      `¿Usar ${source.email} para acceder a tu cuenta de Podcasts?`
    ))) return null;
    const {challenge} = await post('challenge');
    const {ticket} = await otherClient.request('/admin/podcast-ticket',{method:'POST',body:{challenge,purpose}});
    const result = await post(purpose,{ticket});
    if (purpose === 'login') client.setCsrfToken(result.csrfToken);
    return result;
  }
  function last() {
    try { return sessionStorage.getItem('dw:workspace'); } catch { return null; }
  }
  return {
    pilot,
    async restore() {
      const token = session.tokenFromFragment();
      if (token) { session.clearFragment(); return session.exchange(token); }
      try { return await session.restore(); }
      catch(error) {
        if (pilot && error.status === 401 && last() === 'communityAdmin') {
          try { return await handoff('login'); } catch { /* Keep direct login available. */ }
        }
        throw error;
      }
    },
    continueLogin: () => handoff('login'),
    show(result) {
      if (!bar) return;
      both.hidden = !result;
      link.hidden = !(pilot && result?.pairing);
      if (!link.hidden) setLink(result.pairing === 'linked');
      if (result) {
        try { sessionStorage.setItem('dw:workspace', workspace); } catch {}
      }
    },
    async logout() {
      const everywhere = all;
      const end = async work => {
        try { await work(); } catch(error) { if (error.status !== 401) throw error; }
      };
      const tasks = [end(()=>session.logout())];
      if (everywhere) tasks.push(end(async()=>{ await other.restore(); await other.logout(); }));
      const [current, remote] = await Promise.allSettled(tasks);
      if (current.status === 'rejected') {
        if (everywhere) {
          status.textContent = remote.status === 'rejected'
            ? local('Could not confirm sign-out in either workspace.', 'No se pudo confirmar el cierre en ninguna de las áreas.')
            : local('Signed out of the other workspace. Try signing out here again.', 'Saliste de la otra área. Vuelve a intentar salir de aquí.');
          return null;
        }
        throw current.reason;
      }
      try { sessionStorage.removeItem('dw:workspace'); } catch {}
      return remote?.status === 'rejected'
        ? local('Signed out here. Could not confirm sign-out in the other workspace.',
          'Saliste de esta área. No se pudo confirmar el cierre en la otra área.') : '';
    }
  };
}
