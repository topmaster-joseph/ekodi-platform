/* EKODI Insurance admin at ekodi.kr/insurance/admin (INS-ADMIN-PATH-001).
 * Same central-admin authority as ekodi.kr/admin: the page holds no power of
 * its own. Central auth returns #ekodi_admin_token=…, kept in this tab's
 * sessionStorage (the key the insurance admin modules already use); every API
 * call is authorized by the central admin session behind /api/insurance/admin/*.
 */
(() => {
  'use strict';
  const TOKEN_KEY = 'ekodi-auth-token';
  const store = { get: () => { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } }, set: (v) => { try { sessionStorage.setItem(TOKEN_KEY, v); } catch {} }, clear: () => { try { sessionStorage.removeItem(TOKEN_KEY); } catch {} } };
  const $ = (id) => document.getElementById(id);
  function takeHandoff() {
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
    const value = hash.get('ekodi_admin_token');
    if (!value) return;
    if (/^[A-Za-z0-9._~+/=-]{16,256}$/.test(value)) store.set(value);
    history.replaceState(null, document.title, location.pathname + location.search);
  }
  function gate(text, showLogin) {
    $('insAdminGate').hidden = false; $('insAdminApp').hidden = true;
    $('insAdminGateText').textContent = text;
    $('insAdminLogin').hidden = !showLogin;
  }
  async function session() {
    const token = store.get();
    if (!token) return null;
    try {
      const response = await fetch('/api/session', { headers: { authorization: `Bearer ${token}` }, cache: 'no-store', credentials: 'same-origin' });
      if (!response.ok) return null;
      const data = await response.json();
      return data?.authenticated && data.email ? data : null;
    } catch { return null; }
  }
  async function mount(who) {
    $('insAdminGate').hidden = true; $('insAdminApp').hidden = false; $('insAdminLogout').hidden = false;
    $('insAdminLogout').title = who.email;
    // The modules resolve their stylesheets relative to the page; serve them from /admin/.
    for (const name of ['insurance-admin', 'insurance-network-admin', 'insurance-advisor-admin', 'insurance-practice-admin', 'insurance-support-admin']) {
      const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = `/admin/${name}.css`; document.head.append(link);
    }
    await import('/admin/insurance-admin.js');
    const open = () => {
      const button = document.querySelector('.sidebar [data-section="insurance"]');
      if (!button) return false;
      button.click();
      const label = button.querySelector('span'); if (label) label.textContent = '보험 관리';
      const title = $('pageTitle'); if (title) title.textContent = '보험 관리';
      return true;
    };
    if (!open()) setTimeout(open, 120);
  }
  async function boot() {
    takeHandoff();
    $('insAdminLogout').addEventListener('click', async () => {
      const token = store.get();
      try { if (token) await fetch('/api/logout', { method: 'POST', headers: { authorization: `Bearer ${token}` } }); } catch {}
      store.clear(); location.replace('/insurance/admin');
    });
    const who = await session();
    if (!who) { store.clear(); gate('최고관리자(에코디 관리자) 계정으로 로그인하면 상담요청·설계사·제휴자료·고객지원 안내·공지사항을 이 화면에서 관리할 수 있습니다.', true); return; }
    try { await mount(who); } catch (error) { gate(`관리 화면을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요. (${String(error?.message || error).slice(0, 80)})`, false); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
})();
