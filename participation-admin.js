// EKODI-PARTICIPATION-001 (2026-12-13): 최고관리자 전용 「참여관리」 패널.
// 소유자 지시: 최고관리자 전용 사이트에서는 참여관리 메뉴의 사이트 선택 상자로 사이트별 QR 접수 현황을
// 파악하고 관리한다. 사이트 마이페이지에서는 사이트 관리자와 같은 참여관리를 쓴다(shell/site-member-menu.js).
// 숫자·목록은 같은 출처 중계(/checkin/api)로 EKODI Presence에서 읽고, 권한은 DB(presence_staff_allowed:
// 사이트 관리자 또는 profiles.platform_admin)가 다시 확인한다. 선택한 사이트의 관리 화면(/checkin/manage)을
// 같은 출처 프레임으로 열어 승인·반려·QR을 그대로 다룬다.
const SECTION = 'participation';
const MODULE_ID = 'ekodiParticipationAdmin';
const TOKEN_KEY = 'ekodi-auth-token';
const SESSION_URL = 'https://ekodi.kr/api/session';
const SB_STORAGE_KEY = 'sb-renzehysxirjilvdxacv-auth-token';

export const PARTICIPATION_ADMIN_SECTION = SECTION;
// Must match CHECKIN_SITES in checkin-route.js (test/participation-admin.test.mjs keeps them in sync).
export const PARTICIPATION_SITES = Object.freeze([
  Object.freeze({ key: 'church', tenant: 'ekodi-church', name: '에코디교회' }),
  Object.freeze({ key: 'mission', tenant: 'ekodimission', name: '에코디선교회' }),
  Object.freeze({ key: 'cgma', tenant: 'cheonggye', name: '청계면상인회' }),
  Object.freeze({ key: 'biz', tenant: 'ekodibiz', name: '에코디비즈' }),
  Object.freeze({ key: 'mnubiz', tenant: 'mnubiz', name: '경영동문회' }),
  Object.freeze({ key: 'jubilee', tenant: 'jubilee', name: '희년세상협동조합' }),
  Object.freeze({ key: 'open', tenant: 'open', name: '열린유통협동조합' }),
]);

export function summarizeParticipation(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  return {
    sites: list.length,
    reachable: list.filter((r) => r.ok).length,
    open: list.reduce((n, r) => n + (r.ok ? (r.open || []).length : 0), 0),
    pending: list.reduce((n, r) => n + (r.ok ? Number(r.pending_total || 0) : 0), 0),
  };
}

if (typeof document !== 'undefined' && !document.getElementById(MODULE_ID)) {
  const content = document.querySelector('.content');
  const nav = document.querySelector('.sidebar nav');
  const root = document.documentElement;
  root.dataset.ekodiParticipationAuthorized = 'pending';

  const style = document.createElement('style');
  style.id = 'ekodi-participation-style';
  style.textContent = `
html:not([data-ekodi-participation-authorized="true"]) .sidebar [data-section="participation"]{display:none!important}
.ekodi-pt{display:grid;gap:12px;padding-bottom:88px}
.ekodi-pt-head{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;flex-wrap:wrap}.ekodi-pt-head h2{margin:2px 0 4px;font-size:23px}.ekodi-pt-head p{margin:0}
.ekodi-pt-kicker{font-size:11px;font-weight:850;letter-spacing:.08em;color:var(--ekodi-ui-accent,#155eef)}
.ekodi-pt-pick{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-weight:700}.ekodi-pt-pick select,.ekodi-pt-pick button{min-height:38px;padding:6px 12px;border-radius:9px;border:1px solid var(--admin-border,#d9e2ec);font:inherit;background:var(--ekodi-ui-surface,#fff)}
.ekodi-pt-table{width:100%;border-collapse:collapse;background:var(--ekodi-ui-surface,#fff);border:1px solid var(--admin-border,#d9e2ec);border-radius:12px;overflow:hidden;font-size:14px}
.ekodi-pt-table th,.ekodi-pt-table td{padding:8px 10px;border-bottom:1px solid var(--admin-border,#e5e7eb);text-align:left}
.ekodi-pt-table tr[aria-selected="true"]{background:#f0fdfa}.ekodi-pt-table button{font:inherit;padding:4px 10px;border-radius:8px;border:1px solid #0f766e;background:#fff;color:#0f766e;cursor:pointer}
.ekodi-pt-pending{font-weight:800;color:#b45309}.ekodi-pt-note{font-size:12px;color:var(--admin-secondary,#66768a)}
.ekodi-pt-frame{width:100%;min-height:1100px;border:1px solid var(--admin-border,#d9e2ec);border-radius:12px;background:#f6f7f9}
@media(max-width:760px){.ekodi-pt-table th:nth-child(3),.ekodi-pt-table td:nth-child(3){display:none}.ekodi-pt-frame{min-height:1400px}}
`;
  document.head.append(style);

  const panel = document.createElement('section');
  panel.id = MODULE_ID;
  panel.className = 'section ekodi-pt hidden-panel';
  panel.dataset.panel = SECTION;
  panel.hidden = true;
  panel.innerHTML = `
    <div class="ekodi-pt-head">
      <div>
        <p class="ekodi-pt-kicker">EKODI PARTICIPATION</p>
        <h2>참여관리</h2>
        <p>사이트별 QR 출석 접수 현황입니다. 사이트를 고르면 그 사이트의 참여관리 화면(출석 요청 승인·반려, 현장·주보 QR)이 아래에 열립니다.</p>
      </div>
      <label class="ekodi-pt-pick">사이트 <select data-pt-site aria-label="사이트 선택"></select><button type="button" data-pt-refresh>새로고침</button></label>
    </div>
    <table class="ekodi-pt-table"><thead><tr><th>사이트</th><th>열린 모임</th><th>최근 모임</th><th>승인 대기</th><th></th></tr></thead><tbody data-pt-rows></tbody></table>
    <p class="ekodi-pt-note" data-pt-status></p>
    <iframe class="ekodi-pt-frame" data-pt-frame title="선택한 사이트 참여관리" loading="lazy"></iframe>`;
  content?.append(panel);

  const select = panel.querySelector('[data-pt-site]');
  const rowsBox = panel.querySelector('[data-pt-rows]');
  const statusBox = panel.querySelector('[data-pt-status]');
  const frame = panel.querySelector('[data-pt-frame]');
  for (const s of PARTICIPATION_SITES) select.append(Object.assign(document.createElement('option'), { value: s.key, textContent: s.name }));
  let authorized = false; let authorizationInFlight = null; let loading = null; let rows = [];

  const when = (v) => { try { return new Date(v).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  function adminToken() { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } }
  function memberToken() {
    try { const raw = JSON.parse(localStorage.getItem(SB_STORAGE_KEY) || 'null'); const s = raw?.currentSession || raw?.session || raw; return s?.access_token || ''; } catch { return ''; }
  }
  function openSite(key) {
    if (!PARTICIPATION_SITES.some((s) => s.key === key)) return;
    select.value = key;
    for (const tr of rowsBox.querySelectorAll('tr')) tr.setAttribute('aria-selected', String(tr.dataset.ptKey === key));
    const src = `/checkin/manage?site=${encodeURIComponent(key)}&embed=1`;
    if (frame.getAttribute('src') !== src) frame.setAttribute('src', src);
  }
  function render() {
    rowsBox.replaceChildren(...rows.map((r) => {
      const tr = document.createElement('tr'); tr.dataset.ptKey = r.key;
      const cell = (text, cls) => { const td = document.createElement('td'); td.textContent = text; if (cls) td.className = cls; return td; };
      const recent = r.ok && r.recent?.[0] ? `${r.recent[0].title} · ${when(r.recent[0].starts_at)}` : '-';
      const pending = r.ok ? Number(r.pending_total || 0) : null;
      tr.append(cell(r.name), cell(r.ok ? `${(r.open || []).length}개` : (r.status === 403 ? '권한 없음·미개설' : '연결 안 됨')), cell(recent),
        cell(pending === null ? '-' : `${pending}건`, pending ? 'ekodi-pt-pending' : ''));
      const td = document.createElement('td'); const b = document.createElement('button'); b.type = 'button'; b.textContent = '관리';
      b.addEventListener('click', () => openSite(r.key)); td.append(b); tr.append(td);
      return tr;
    }));
    const sum = summarizeParticipation(rows);
    statusBox.textContent = `${sum.sites}개 사이트 · 열린 모임 ${sum.open}개 · 승인 대기 ${sum.pending}건`;
    openSite(select.value || PARTICIPATION_SITES[0].key);
  }
  async function loadData() {
    if (loading) return loading;
    loading = (async () => {
      const token = memberToken();
      if (!token) { statusBox.textContent = '통합 로그인 세션이 없어 현황을 읽지 못했습니다. 아래 관리 화면에서 로그인하면 다시 새로고침해 주세요.'; rows = []; rowsBox.replaceChildren(); openSite(select.value || 'church'); return; }
      rows = await Promise.all(PARTICIPATION_SITES.map(async (s) => {
        try {
          const r = await fetch(`/checkin/api?tenant=${encodeURIComponent(s.tenant)}&overview=1`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
          const d = r.ok ? await r.json() : null;
          return { ...s, ok: r.ok && !!d, status: r.status, ...(d || {}) };
        } catch { return { ...s, ok: false, status: 0 }; }
      }));
      render();
    })().finally(() => { loading = null; });
    return loading;
  }
  select.addEventListener('change', () => openSite(select.value));
  panel.querySelector('[data-pt-refresh]')?.addEventListener('click', () => loadData());

  async function readSession() {
    const headers = new Headers(); if (adminToken()) headers.set('authorization', `Bearer ${adminToken()}`);
    const r = await fetch(SESSION_URL, { headers, cache: 'no-store' });
    if (!r.ok) throw new Error(`관리자 세션 확인 실패 (${r.status})`);
    return r.json();
  }
  function ensureNav() {
    if (!authorized || !nav) return;
    let button = nav.querySelector(`[data-section="${SECTION}"]`);
    if (!button) {
      button = document.createElement('button'); button.type = 'button'; button.className = 'nav'; button.dataset.section = SECTION;
      button.append(document.createTextNode('✓ ')); const label = document.createElement('span'); label.textContent = '참여관리'; button.append(label); nav.append(button);
    }
    button.hidden = false; button.removeAttribute('aria-hidden'); button.disabled = false;
    window.dispatchEvent(new CustomEvent('ekodi-nav-changed', { detail: { section: SECTION } }));
  }
  function deny() {
    authorized = false; root.dataset.ekodiParticipationAuthorized = 'false';
    nav?.querySelector(`[data-section="${SECTION}"]`)?.remove();
    panel.hidden = true; panel.classList.add('hidden-panel');
    if (location.hash.toLowerCase() === `#${SECTION}`) { history.replaceState(history.state, '', `${location.pathname}${location.search}#campus`); window.EKODIAdminPanels?.activate?.('campus'); }
  }
  function authorize() {
    if (authorizationInFlight) return authorizationInFlight;
    authorizationInFlight = (async () => {
      try {
        const session = await readSession();
        if (session?.role !== 'super_admin') return deny();
        authorized = true; root.dataset.ekodiParticipationAuthorized = 'true'; ensureNav();
        if (location.hash.toLowerCase() === `#${SECTION}` || window.EKODIAdminPanels?.current?.() === SECTION) await loadData();
      } catch (error) { console.warn('[EKODI Participation] authorization check failed', error); deny(); }
    })().finally(() => { authorizationInFlight = null; });
    return authorizationInFlight;
  }
  window.addEventListener('ekodi-admin-section-changed', (event) => {
    if (event.detail?.section !== SECTION) return;
    if (!authorized) { void authorize(); return; }
    if (location.hash.toLowerCase() !== `#${SECTION}`) history.replaceState(history.state, '', `${location.pathname}${location.search}#${SECTION}`);
    void loadData();
  });
  window.addEventListener('ekodi-admin-context-changed', (event) => {
    if (!authorized) return;
    if (event.detail?.context?.type !== 'platform') { nav?.querySelector(`[data-section="${SECTION}"]`)?.remove(); if (window.EKODIAdminPanels?.current?.() === SECTION) window.EKODIAdminPanels.activate('campus'); }
    else ensureNav();
  });
  void authorize();
}
