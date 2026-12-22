// EKODI-ACCESS-MATRIX-001: 최고관리자 「접근권한」 표. 사이트를 고르고 메뉴별 읽기·수정·삭제·결제를 체크한다.
// 화면은 값을 보여 주고 저장 요청만 한다. 판정은 서버(access-matrix-core.js를 쓰는 각 API)가 한다.
const SECTION = 'access-matrix';
const MODULE_ID = 'ekodiAccessMatrix';
const API = '/api/control/access-matrix';
const ACTIONS = [['read', '읽기'], ['write', '수정'], ['delete', '삭제'], ['pay', '결제']];
export const ACCESS_MATRIX_SECTION = SECTION;

// 체크 상태 규칙: 수정·삭제·결제를 켜면 읽기도 켜지고, 읽기를 끄면 나머지도 꺼진다.
export function toggleAccess(current = [], action, on) {
  const next = new Set(current);
  if (on) { next.add(action); next.add('read'); } else if (action === 'read') next.clear(); else next.delete(action);
  return ACTIONS.map(([id]) => id).filter((id) => next.has(id));
}
// 저장 전 확인창에 보일 변경 내용.
export function describeChanges(items = [], before = {}, after = {}) {
  const words = (list) => (list.length ? ACTIONS.filter(([id]) => list.includes(id)).map(([, label]) => label).join('·') : '접근 안 됨');
  return items.filter((i) => String(before[i.key]) !== String(after[i.key])).map((i) => `${i.label}: ${words(before[i.key])} → ${words(after[i.key])}`);
}

if (typeof document !== 'undefined' && !document.getElementById(MODULE_ID)) {
  const content = document.querySelector('.content');
  const nav = document.querySelector('.sidebar nav');
  const root = document.documentElement;
  root.dataset.ekodiAccessMatrixAuthorized = 'pending';
  const style = document.createElement('style');
  style.textContent = `
html:not([data-ekodi-access-matrix-authorized="true"]) .sidebar [data-section="${SECTION}"]{display:none!important}
.ekodi-am,.ekodi-am *{box-sizing:border-box}.ekodi-am{display:grid;gap:10px;padding-bottom:88px;text-align:left}.ekodi-am h2{margin:0 0 2px;font-size:21px}.ekodi-am p{margin:0}
.ekodi-am-note{font-size:13px;color:var(--admin-secondary,#5b6a7d)}
.ekodi-am-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:end}.ekodi-am-bar label{display:grid;gap:3px;font-size:13px;font-weight:700;flex:1 1 200px;min-width:0}
.ekodi-am select,.ekodi-am input[type=email],.ekodi-am-bar button{min-height:40px;padding:6px 12px;border-radius:9px;border:1px solid var(--admin-border,#cfd9e4);font:inherit;background:var(--ekodi-ui-surface,#fff);color:inherit;min-width:0;width:100%}
.ekodi-am-bar button{width:auto;cursor:pointer;font-weight:700}.ekodi-am-bar button:disabled{opacity:.45;cursor:default}.ekodi-am-bar button[data-am-save]{background:#0f766e;border-color:#0f766e;color:#fff}
.ekodi-am table{width:100%;border-collapse:collapse;background:var(--ekodi-ui-surface,#fff);font-size:14px}
.ekodi-am th,.ekodi-am td{padding:8px 6px;border-bottom:1px solid var(--admin-border,#e5e7eb);text-align:center}.ekodi-am th:first-child,.ekodi-am td:first-child{text-align:left}
.ekodi-am td small{display:block;color:var(--admin-secondary,#5b6a7d)}.ekodi-am td input{width:22px;height:22px;accent-color:#0f766e}
.ekodi-am tr[data-changed="true"]{background:#fffbeb}.ekodi-am details{border:1px solid var(--admin-border,#d9e2ec);border-radius:10px;padding:8px 12px;font-size:13px}.ekodi-am summary{cursor:pointer;font-weight:700}
.ekodi-am [data-am-status][data-error="true"]{color:#b91c1c}
`;
  document.head.append(style);
  const panel = document.createElement('section');
  panel.id = MODULE_ID; panel.className = 'section ekodi-am hidden-panel'; panel.dataset.panel = SECTION; panel.hidden = true;
  panel.innerHTML = `
    <div><h2>접근권한</h2><p class="ekodi-am-note">사이트와 대상을 고르고 허용할 동작을 체크하세요. 체크하지 않은 동작은 서버에서도 막힙니다.</p></div>
    <table><thead><tr><th>구분</th><th>볼 수 있는 범위</th><th>권한</th></tr></thead><tbody>
      <tr><td>비회원</td><td>공개된 사이트</td><td>읽기</td></tr><tr><td>회원</td><td>그 사이트 마이페이지</td><td>등급별 (각 사이트 회원등급)</td></tr>
      <tr><td>관리자</td><td>마이페이지 + 사이트관리</td><td>아래 표에서 설정</td></tr><tr><td>최고관리자</td><td>모든 사이트 (구독교회 포함)</td><td>전체 · 항상 고정</td></tr></tbody></table>
    <div class="ekodi-am-bar"><label>사이트<select data-am-site></select></label><label>대상<select data-am-who></select></label>
      <label>다른 관리자 이메일<input type="email" data-am-email placeholder="목록에 없을 때 입력"></label><button type="button" data-am-add>대상 추가</button></div>
    <table><thead><tr><th>사이트관리 메뉴</th>${ACTIONS.map(([, label]) => `<th>${label}</th>`).join('')}</tr></thead><tbody data-am-rows></tbody></table>
    <div class="ekodi-am-bar"><button type="button" data-am-save disabled>저장</button><button type="button" data-am-reset disabled>기본값으로</button><button type="button" data-am-revert disabled>마지막 변경 되돌리기</button></div>
    <p class="ekodi-am-note" data-am-status role="status" aria-live="polite"></p>
    <details><summary>아직 이 표에서 바꿀 수 없는 메뉴</summary><p class="ekodi-am-note">지금은 역할 권한대로 동작합니다. 서버 확인을 연결한 뒤 표로 옮깁니다.</p><p data-am-locked></p></details>
    <details><summary>변경 기록</summary><div data-am-history></div></details>`;
  content?.append(panel);
  const $ = (name) => panel.querySelector(`[data-am-${name}]`);
  let authorized = false, sites = [], detail = null, who = '*', draft = {}, busy = false;

  const token = () => { try { return sessionStorage.getItem('ekodi-auth-token') || ''; } catch { return ''; } };
  async function call(path = '', options = {}) {
    const headers = new Headers(options.body ? { 'content-type': 'application/json' } : {});
    if (token()) headers.set('authorization', `Bearer ${token()}`);
    const response = await fetch(API + path, { ...options, headers, cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || `요청 실패 (${response.status})`), { code: data.code });
    return data;
  }
  const say = (text, error = false) => { $('status').textContent = text; $('status').dataset.error = String(error); };
  const site = () => sites.find((s) => s.site === $('site').value) || null;
  const stored = (item, principal) => detail?.rules.find((r) => r.item === item && r.principal === principal)?.actions;
  // 사람 규칙 → 관리자 전체 규칙 → 역할 기본값(전체) 순서. 서버 판정과 같다.
  const valueOf = (item, principal) => stored(item.key, principal) || stored(item.key, '*') || item.actions;
  const current = () => Object.fromEntries((site()?.items || []).map((i) => [i.key, [...valueOf(i, who)]]));
  const dirty = () => describeChanges(site()?.items || [], current(), draft).length > 0;
  function buttons() {
    $('save').disabled = busy || !dirty();
    $('reset').disabled = busy || !detail?.rules.some((r) => r.principal === who);
    $('revert').disabled = busy || !detail?.revision;
    for (const row of $('rows').rows) if (row.dataset.key) row.dataset.changed = String(String(current()[row.dataset.key]) !== String(draft[row.dataset.key]));
  }
  function renderRows() {
    const items = site()?.items || [];
    $('rows').replaceChildren(...items.map((item) => {
      const tr = document.createElement('tr'); tr.dataset.key = item.key;
      const name = document.createElement('td'); name.textContent = item.label;
      if (item.note) { const small = document.createElement('small'); small.textContent = item.note; name.append(small); }
      tr.append(name, ...ACTIONS.map(([id, label]) => {
        const td = document.createElement('td');
        if (!item.actions.includes(id)) { td.textContent = '–'; return td; }
        const box = document.createElement('input'); box.type = 'checkbox'; box.checked = draft[item.key].includes(id); box.dataset.action = id;
        box.setAttribute('aria-label', `${item.label} ${label}`);
        box.addEventListener('change', () => {
          draft[item.key] = toggleAccess(draft[item.key], id, box.checked).filter((a) => item.actions.includes(a));
          for (const other of tr.querySelectorAll('input')) other.checked = draft[item.key].includes(other.dataset.action);
          buttons();
        });
        td.append(box); return td;
      }));
      return tr;
    }));
    if (!items.length) { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 5; td.textContent = '이 사이트는 아직 표에서 바꿀 수 있는 메뉴가 없습니다.'; tr.append(td); $('rows').append(tr); }
    buttons();
  }
  function renderDetail() {
    const people = new Map((detail?.people || []).map((p) => [p.email, p.email]));
    for (const r of detail?.rules || []) if (r.principal !== '*') people.set(r.principal, r.principal);
    if (who !== '*') people.set(who, who);
    const option = (value, text) => Object.assign(document.createElement('option'), { value, textContent: text });
    $('who').replaceChildren(option('*', '관리자 전체'), ...[...people.keys()].map((email) => option(email, detail?.rules.some((r) => r.principal === email) ? `${email} · 개별 설정` : email)));
    $('who').value = who;
    $('locked').textContent = (site()?.locked || []).map((m) => m.label).join(' · ') || '없음';
    $('history').replaceChildren(...(detail?.history || []).map((h) => Object.assign(document.createElement('p'), { textContent: `${new Date(h.created_at).toLocaleString('ko-KR')} · ${h.action === 'revert' ? '되돌림' : '저장'} · ${h.actor}` })));
    if (!detail?.history?.length) $('history').textContent = '아직 변경이 없습니다.';
    draft = current(); renderRows();
  }
  async function run(work, done = '') {
    if (busy) return; busy = true; buttons();
    try { await work(); say(done); } catch (error) { say(error.message, true); } finally { busy = false; buttons(); }
  }
  const openSite = (keep = false) => run(async () => {
    if (!keep) who = '*';
    detail = null; draft = {}; $('rows').replaceChildren();
    detail = await call(`/${encodeURIComponent($('site').value)}`); renderDetail();
  });
  const put = (rules) => call(`/${encodeURIComponent(detail.site)}`, { method: 'PUT', body: JSON.stringify({ revision: detail.revision, rules }) });
  $('site').addEventListener('change', () => openSite());
  $('who').addEventListener('change', () => { who = $('who').value; draft = current(); renderRows(); });
  $('add').addEventListener('click', () => {
    const input = $('email'), email = input.value.trim().toLowerCase();
    if (!detail || !email || !input.checkValidity()) return say('이메일을 확인해 주세요.', true);
    who = email; input.value = ''; renderDetail(); say('대상을 골랐습니다. 체크를 바꾸고 저장하면 적용됩니다.');
  });
  $('save').addEventListener('click', () => {
    const items = site()?.items || [], changes = describeChanges(items, current(), draft);
    if (!changes.length || !confirm(`${site().label} · ${who === '*' ? '관리자 전체' : who}\n\n${changes.join('\n')}\n\n적용할까요?`)) return;
    const changed = items.filter((i) => String(current()[i.key]) !== String(draft[i.key]));
    const rules = [...detail.rules.filter((r) => !(r.principal === who && changed.some((i) => i.key === r.item))), ...changed.map((i) => ({ item: i.key, principal: who, actions: draft[i.key] }))];
    void run(async () => { detail = await put(rules); renderDetail(); }, '저장했습니다. 바로 적용됩니다.');
  });
  $('reset').addEventListener('click', () => {
    if (!confirm(`${who === '*' ? '관리자 전체' : who} 설정을 지우고 기본값으로 돌릴까요?`)) return;
    void run(async () => { detail = await put(detail.rules.filter((r) => r.principal !== who)); renderDetail(); }, '기본값으로 돌렸습니다.');
  });
  $('revert').addEventListener('click', () => {
    if (!confirm('이 사이트의 마지막 변경을 되돌릴까요?')) return;
    void run(async () => { detail = await call(`/${encodeURIComponent(detail.site)}/revert`, { method: 'POST', body: JSON.stringify({ revision: detail.revision }) }); renderDetail(); }, '되돌렸습니다.');
  });
  async function load() {
    if (sites.length) return;
    try { sites = (await call()).sites; } catch (error) { return say(error.message, true); }
    $('site').replaceChildren(...[...sites].sort((a, b) => Number(b.items.length > 0) - Number(a.items.length > 0)).map((s) => Object.assign(document.createElement('option'), { value: s.site, textContent: s.items.length ? s.label : `${s.label} (현황만)` })));
    await openSite();
  }
  function ensureNav() {
    if (!authorized || !nav) return;
    if (!nav.querySelector(`[data-section="${SECTION}"]`)) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'nav'; button.dataset.section = SECTION;
      const label = document.createElement('span'); label.textContent = '접근권한'; button.append(document.createTextNode('✓ '), label); nav.append(button);
    }
    window.dispatchEvent(new CustomEvent('ekodi-nav-changed', { detail: { section: SECTION } }));
  }
  async function authorize() {
    try {
      const headers = new Headers(); if (token()) headers.set('authorization', `Bearer ${token()}`);
      const response = await fetch('/api/session', { headers, cache: 'no-store' });
      authorized = response.ok && (await response.json())?.role === 'super_admin';
    } catch { authorized = false; }
    root.dataset.ekodiAccessMatrixAuthorized = String(authorized);
    if (!authorized) { nav?.querySelector(`[data-section="${SECTION}"]`)?.remove(); return; }
    ensureNav();
    if (location.hash.toLowerCase() === `#${SECTION}` || !panel.hidden) await load();
  }
  window.addEventListener('ekodi-admin-section-changed', (event) => { if (event.detail?.section === SECTION) void (authorized ? load() : authorize()); });
  void authorize();
}
