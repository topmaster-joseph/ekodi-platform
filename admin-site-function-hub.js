// ADMIN-SITE-FUNCTION-HUB-001 (2026-12-21 소유자 지시): 최고관리자 「사이트별 기능」 패널.
// 기능 메뉴(설정·운영, 회원·권한, 행사·참여, 채널·소식, AI 기능, 재무·문서, 매장·몰, 기타)를 누르면
// 사이트 선택 상자로 사이트를 고르고, 그 사이트 마이페이지 「사이트관리」 탭과 같은 메뉴·같은 화면을 아래에서 연다.
//  - 메뉴 목록: /workspace-api/v1/site-chrome/admin-catalog (사이트관리 탭이 쓰는 adminHub 와 같은 계산, 최고관리자 전용)
//  - 화면: 사이트관리 탭과 같은 같은 출처 프레임(?embed=my). 저장·권한은 각 화면·API가 다시 확인한다.
//  - 선택한 사이트·메뉴는 주소(?site=&item=)에 남아 새로고침·공유해도 유지된다.
//  - 즐겨찾기·최근 사용은 이 브라우저에만 저장한다(실패해도 기능은 그대로).
// AI-MODULE-COMMON-SITE-001: AI 기능 메뉴에는 같은 기능의 최고관리자 공통설정으로 가는 짝 링크를 단다.
import {
  SITE_FUNCTIONS, SITE_FUNCTION_ALL_SECTION, SITE_FUNCTION_COMPARE_SECTION, SITE_FUNCTION_SECTIONS,
  siteFunctionBySection, siteFunctionItems, sitesForFunction, siteFunctionMatrix, orderSitesByPreference, commonSectionForFunction,
} from './admin-site-functions.js';

const MODULE_ID = 'ekodiSiteFunctionHub';
const CATALOG_URL = '/workspace-api/v1/site-chrome/admin-catalog';
const SESSION_URL = 'https://ekodi.kr/api/session';
const ADMIN_TOKEN_KEY = 'ekodi-auth-token';
const SB_TOKEN = /^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/;
const PREF_KEY = 'ekodi-admin-site-fn-prefs';
const CACHE_KEY = 'ekodi-admin-site-fn-catalog';
const CACHE_MS = 10 * 60 * 1000;

export const SITE_FUNCTION_HUB_MODULE = MODULE_ID;
export const SITE_FUNCTION_HUB_SECTIONS = SITE_FUNCTION_SECTIONS;

const COMMON_LABELS = Object.freeze({
  'engine-common': '공통모듈 AI · 회의·회의록',
  'ai-settings': 'AI·자동화 공통 정책', 'promotion-autopost': '홍보 자동게시 공통현황', 'promotion-channels': '사이트별 채널 공통현황',
  participation: '참여관리(전체 사이트)', finance: '결제·회계 공통운영', 'public-site-controls': '공통 UI·사이트 설정', 'language-status': '언어·번역 공통현황',
  'site-health': '사이트 자동점검',
});

if (typeof document !== 'undefined' && !document.getElementById(MODULE_ID)) {
  const content = document.querySelector('.content');
  const nav = document.querySelector('.sidebar nav');
  const root = document.documentElement;
  root.dataset.ekodiSiteFnAuthorized = 'pending';

  const style = document.createElement('style');
  style.id = 'ekodi-site-fn-style';
  const hideNav = SITE_FUNCTION_SECTIONS.map((s) => `html:not([data-ekodi-site-fn-authorized="true"]) .sidebar [data-section="${s}"]`).join(',');
  style.textContent = `${hideNav}{display:none!important}
html body .sidebar .admin-global-details[data-admin-site-classes="true"] .admin-detail-item[data-admin-detail-menu^="site-fn-"]{grid-column:auto!important}
html body .sidebar .admin-global-details[data-admin-site-classes="true"] .admin-detail-item[data-admin-detail-menu="site-class-all"]{grid-column:1 / -1!important}
.ekodi-sf{display:grid;gap:10px;padding-bottom:88px;text-align:left}
.ekodi-sf-head h2{margin:0 0 2px;font-size:21px}.ekodi-sf-head p{margin:0;color:var(--admin-secondary,#66768a);font-size:13px}
.ekodi-sf-kicker{font-size:11px;font-weight:850;letter-spacing:.08em;color:var(--ekodi-ui-accent,#155eef);margin:0}
.ekodi-sf-pick{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.ekodi-sf-pick input,.ekodi-sf-pick select,.ekodi-sf-pick button{min-height:36px;padding:5px 10px;border-radius:9px;border:1px solid var(--admin-border,#d9e2ec);font:inherit;background:var(--ekodi-ui-surface,#fff)}
.ekodi-sf-pick input{flex:1 1 140px;min-width:0}.ekodi-sf-pick select{flex:2 1 200px;min-width:0}
.ekodi-sf-pick [data-sf-fav][aria-pressed="true"]{color:#b45309;border-color:#f59e0b;background:#fffbeb}
.ekodi-sf-chips{display:flex;gap:6px;flex-wrap:wrap}.ekodi-sf-chips button{font:inherit;font-size:13px;padding:3px 10px;border-radius:999px;border:1px solid var(--admin-border,#d9e2ec);background:var(--ekodi-ui-surface,#fff);cursor:pointer}
.ekodi-sf-chips button[aria-pressed="true"]{border-color:#0f766e;color:#0f766e;background:#f0fdfa;font-weight:700}
.ekodi-sf-banner{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:7px 10px;border-radius:10px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;font-size:13px}
.ekodi-sf-banner a,.ekodi-sf-banner button{font:inherit;font-size:13px;color:#1d4ed8;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline}
.ekodi-sf-items{display:flex;gap:6px;flex-wrap:wrap}
.ekodi-sf-items button{font:inherit;font-size:14px;padding:6px 12px;border-radius:9px;border:1px solid var(--admin-border,#d9e2ec);background:var(--ekodi-ui-surface,#fff);cursor:pointer}
.ekodi-sf-items button[aria-selected="true"]{border-color:#0f766e;background:#0f766e;color:#fff;font-weight:700}
.ekodi-sf-common{font-size:12px;color:var(--admin-secondary,#66768a)}.ekodi-sf-common button{font:inherit;font-size:12px;color:#1d4ed8;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline}
.ekodi-sf-frame{width:100%;height:520px;border:1px solid var(--admin-border,#d9e2ec);border-radius:12px;background:#fff}
.ekodi-sf-note{font-size:12px;color:var(--admin-secondary,#66768a);margin:0}
.ekodi-sf-table{width:100%;border-collapse:collapse;font-size:13px;background:var(--ekodi-ui-surface,#fff)}
.ekodi-sf-table th,.ekodi-sf-table td{padding:6px 8px;border-bottom:1px solid var(--admin-border,#e5e7eb);text-align:left;white-space:nowrap}
.ekodi-sf-table td button{font:inherit;font-size:13px;min-width:30px;padding:2px 8px;border-radius:7px;border:1px solid #0f766e;background:#fff;color:#0f766e;cursor:pointer}
.ekodi-sf-table td.zero{color:#c0c7d0}.ekodi-sf-wrap{overflow-x:auto}
@media(max-width:760px){.ekodi-sf-head h2{font-size:18px}.ekodi-sf-items button{font-size:13px;padding:5px 9px}}
`;
  document.head.append(style);

  const panel = document.createElement('section');
  panel.id = MODULE_ID;
  panel.className = 'section ekodi-sf hidden-panel';
  panel.dataset.panel = SITE_FUNCTION_SECTIONS.join(' ');
  panel.hidden = true;
  panel.innerHTML = `
    <div class="ekodi-sf-head"><p class="ekodi-sf-kicker">사이트별 기능</p><h2 data-sf-title></h2><p data-sf-desc></p></div>
    <div data-sf-picker>
      <div class="ekodi-sf-pick">
        <input type="search" data-sf-search placeholder="사이트 검색" aria-label="사이트 검색">
        <select data-sf-site aria-label="사이트 선택"></select>
        <button type="button" data-sf-fav aria-pressed="false" title="즐겨찾기">☆</button>
        <button type="button" data-sf-refresh>새로고침</button>
      </div>
      <div class="ekodi-sf-chips" data-sf-recent aria-label="즐겨찾기·최근 사이트"></div>
    </div>
    <div class="ekodi-sf-banner" data-sf-banner hidden></div>
    <div class="ekodi-sf-items" role="tablist" aria-label="사이트관리 메뉴" data-sf-items></div>
    <p class="ekodi-sf-common" data-sf-common hidden></p>
    <iframe class="ekodi-sf-frame" data-sf-frame title="선택한 사이트의 사이트관리 화면" hidden></iframe>
    <div class="ekodi-sf-wrap" data-sf-matrix hidden></div>
    <p class="ekodi-sf-note" data-sf-status></p>`;
  content?.append(panel);

  const $ = (sel) => panel.querySelector(sel);
  const titleBox = $('[data-sf-title]'), descBox = $('[data-sf-desc]'), picker = $('[data-sf-picker]');
  const searchBox = $('[data-sf-search]'), select = $('[data-sf-site]'), favButton = $('[data-sf-fav]');
  const recentBox = $('[data-sf-recent]'), banner = $('[data-sf-banner]'), itemsBox = $('[data-sf-items]');
  const commonBox = $('[data-sf-common]'), frame = $('[data-sf-frame]'), matrixBox = $('[data-sf-matrix]'), statusBox = $('[data-sf-status]');

  let authorized = false; let authorizing = null; let catalog = null; let loading = null;
  let section = ''; let currentSite = ''; let currentItem = '';

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  function prefs() { try { const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); return { favorites: Array.isArray(p.favorites) ? p.favorites.slice(0, 20) : [], recent: Array.isArray(p.recent) ? p.recent.slice(0, 8) : [] }; } catch { return { favorites: [], recent: [] }; } }
  function savePrefs(p) { try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch {} }
  function memberToken() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || ''; if (!SB_TOKEN.test(key)) continue;
        const raw = JSON.parse(localStorage.getItem(key) || 'null'); const s = raw?.currentSession || raw?.session || raw;
        if (s?.access_token && Number(s.expires_at || 0) * 1000 > Date.now() + 15000) return s.access_token;
      }
    } catch {}
    return '';
  }
  function adminToken() { try { return sessionStorage.getItem(ADMIN_TOKEN_KEY) || ''; } catch { return ''; } }
  const fnId = () => siteFunctionBySection(section)?.id || '';
  const siteBy = (subject) => catalog?.sites?.find((s) => s.subject === subject) || null;

  function readUrl() { try { const u = new URL(location.href); return { site: u.searchParams.get('site') || '', item: u.searchParams.get('item') || '' }; } catch { return { site: '', item: '' }; } }
  function writeUrl() {
    try {
      const u = new URL(location.href);
      if (currentSite && section !== SITE_FUNCTION_COMPARE_SECTION) u.searchParams.set('site', currentSite); else u.searchParams.delete('site');
      if (currentItem && section !== SITE_FUNCTION_COMPARE_SECTION) u.searchParams.set('item', currentItem); else u.searchParams.delete('item');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    } catch {}
  }

  async function loadCatalog(force = false) {
    if (!force && catalog) return catalog;
    if (!force) { try { const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null'); if (c?.at > Date.now() - CACHE_MS && Array.isArray(c.data?.sites)) { catalog = c.data; return catalog; } } catch {} }
    if (loading) return loading;
    loading = (async () => {
      const token = memberToken();
      if (!token) { catalog = { sites: [], error: 'NO_MEMBER_SESSION' }; return catalog; }
      try {
        const r = await fetch(CATALOG_URL, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, cache: 'no-store', credentials: 'omit' });
        const data = r.ok ? await r.json() : null;
        catalog = data && Array.isArray(data.sites) ? data : { sites: [], error: `HTTP_${r.status}` };
        if (data?.sites) { try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data })); } catch {} }
      } catch { catalog = { sites: [], error: 'NETWORK' }; }
      return catalog;
    })().finally(() => { loading = null; });
    return loading;
  }

  function fitFrame(reset) {
    try {
      const doc = frame.contentDocument; if (!doc) return;
      if (reset) frame.style.height = '520px';
      const h = Math.max(doc.documentElement.scrollHeight, doc.body?.scrollHeight || 0);
      const cur = frame.getBoundingClientRect().height;
      if (!reset && Math.abs(h - cur) <= 16) return;
      frame.style.height = `${Math.max(520, Math.min(h, 6000))}px`;
    } catch {}
  }
  // 사이트관리 탭과 같게: 프레임 안의 사이트 머리글·보기 탭은 숨기고, 안쪽 관리 화면 링크도 ?embed=my 를 유지한다.
  function flattenFrame() {
    try {
      const doc = frame.contentDocument; if (!doc?.body) return;
      for (const n of doc.querySelectorAll('[data-ekodi-admin-view-tabs],.admin-view-tabs,header[data-ekodi-user-header-root],.ekodi-user-ui-fallback-header')) n.style.setProperty('display', 'none', 'important');
      const work = doc.getElementById('mainPanel'); if (work && doc.querySelector('[data-ekodi-admin-view-tabs]')) work.hidden = false;
      for (const a of doc.querySelectorAll('a[href]')) {
        try {
          const u = new URL(a.getAttribute('href'), frame.contentWindow.location.href);
          if (u.origin !== location.origin || !/^\/[a-z0-9][a-z0-9-]{0,60}\/admin\/[a-z0-9-]+\/?$/i.test(u.pathname) || u.searchParams.get('embed')) continue;
          u.searchParams.set('embed', 'my'); a.setAttribute('href', u.pathname + u.search + u.hash);
        } catch {}
      }
    } catch {}
  }
  let resizeObserver = null;
  frame.addEventListener('load', () => {
    fitFrame(true); flattenFrame();
    try { resizeObserver?.disconnect(); resizeObserver = new ResizeObserver(() => fitFrame(false)); const d = frame.contentDocument; resizeObserver.observe(d.documentElement); if (d.body) resizeObserver.observe(d.body); } catch {}
    try { const mo = new MutationObserver(() => flattenFrame()); const b = frame.contentDocument?.body; if (b) mo.observe(b, { childList: true, subtree: true }); } catch {}
    for (const ms of [250, 800, 2000]) setTimeout(() => fitFrame(false), ms);
  });

  function goCommon(sectionId) { if (sectionId) window.EKODIAdminPanels?.activate?.(sectionId); }

  function renderRecent() {
    const p = prefs(); recentBox.replaceChildren();
    const list = [...new Set([...p.favorites, ...p.recent])].map(siteBy).filter(Boolean).slice(0, 10);
    for (const s of list) {
      const b = el('button', '', `${p.favorites.includes(s.subject) ? '★ ' : ''}${s.label}`); b.type = 'button';
      b.setAttribute('aria-pressed', String(s.subject === currentSite)); b.addEventListener('click', () => openSite(s.subject));
      recentBox.append(b);
    }
    recentBox.hidden = !list.length;
  }

  function renderSelect() {
    const fn = fnId(); const q = searchBox.value.trim().toLowerCase();
    const rows = orderSitesByPreference(sitesForFunction(catalog?.sites || [], fn), prefs())
      .filter((r) => !q || r.label.toLowerCase().includes(q) || r.subject.includes(q));
    select.replaceChildren();
    for (const r of rows) {
      const o = el('option', '', r.available ? `${r.label} · ${r.count}개` : `${r.label} (해당 기능 없음)`);
      o.value = r.subject; o.disabled = !r.available; select.append(o);
    }
    if (!rows.some((r) => r.subject === currentSite && r.available)) currentSite = rows.find((r) => r.available)?.subject || '';
    select.value = currentSite;
    return rows;
  }

  function openItem(item, { load = true } = {}) {
    if (!item) return;
    if (item.top) { window.open(item.href, '_blank', 'noopener'); return; }
    currentItem = item.key;
    for (const b of itemsBox.children) b.setAttribute('aria-selected', String(b.dataset.sfItem === item.key));
    const common = item.commonSection || commonSectionForFunction(fnId());
    commonBox.replaceChildren();
    if (common) {
      commonBox.append('이 화면은 이 사이트 맞춤설정입니다. 모든 사이트에 함께 적용되는 공통설정: ');
      const b = el('button', '', `${COMMON_LABELS[common] || common} ↗`); b.type = 'button'; b.addEventListener('click', () => goCommon(common));
      commonBox.append(b); commonBox.hidden = false;
    } else commonBox.hidden = true;
    frame.hidden = false;
    if (load && frame.getAttribute('src') !== item.href) frame.setAttribute('src', item.href);
    writeUrl();
  }

  function openSite(subject, { wantedItem = '' } = {}) {
    const site = siteBy(subject); if (!site) return;
    currentSite = subject; select.value = subject;
    const p = prefs(); p.recent = [subject, ...p.recent.filter((s) => s !== subject)].slice(0, 8); savePrefs(p);
    favButton.setAttribute('aria-pressed', String(p.favorites.includes(subject))); favButton.textContent = p.favorites.includes(subject) ? '★' : '☆';
    renderRecent();
    const items = siteFunctionItems(site, fnId());
    banner.replaceChildren();
    banner.append(el('span', '', `최고관리자 권한으로 「${site.label}」 사이트관리 화면을 열었습니다. 저장할 때 각 화면이 권한을 다시 확인하고, 변경 기록이 있는 화면에는 로그인한 최고관리자 계정으로 남습니다.`));
    if (site.siteEntry) { const a = el('a', '', '이 사이트 사이트관리에서 열기 ↗'); a.href = site.siteEntry; a.target = '_blank'; a.rel = 'noopener'; banner.append(a); }
    banner.hidden = false;
    itemsBox.replaceChildren();
    for (const i of items) {
      const b = el('button', '', i.top ? `${i.label} ↗` : i.label); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.sfItem = i.key;
      b.title = i.groupLabel ? `${i.groupLabel} · ${i.label}` : i.label; b.addEventListener('click', () => openItem(i)); itemsBox.append(b);
    }
    itemsBox.hidden = !items.length;
    if (!items.length) { frame.hidden = true; commonBox.hidden = true; statusBox.textContent = `「${site.label}」에는 이 기능의 사이트관리 메뉴가 없습니다.`; currentItem = ''; writeUrl(); return; }
    statusBox.textContent = `${site.label} · 이 기능 메뉴 ${items.length}개`;
    openItem(items.find((i) => i.key === wantedItem && !i.top) || items.find((i) => !i.top) || items[0]);
  }

  function renderMatrix() {
    const rows = siteFunctionMatrix(catalog?.sites || []).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'ko'));
    const table = el('table', 'ekodi-sf-table');
    const head = el('tr'); head.append(el('th', '', '사이트'), ...SITE_FUNCTIONS.map((f) => el('th', '', f.label)), el('th', '', '합계'));
    const thead = el('thead'); thead.append(head); table.append(thead);
    const tbody = el('tbody');
    for (const r of rows) {
      const tr = el('tr'); tr.append(el('td', '', r.label));
      for (const f of SITE_FUNCTIONS) {
        const n = r.counts[f.id]; const td = el('td', n ? '' : 'zero');
        if (n) { const b = el('button', '', String(n)); b.type = 'button'; b.title = `${r.label} · ${f.title}`; b.addEventListener('click', () => jump(f.section, r.subject)); td.append(b); } else td.textContent = '-';
        tr.append(td);
      }
      tr.append(el('td', '', String(r.total))); tbody.append(tr);
    }
    table.append(tbody); matrixBox.replaceChildren(table); matrixBox.hidden = false;
    statusBox.textContent = `${rows.length}개 사이트 · 숫자를 누르면 그 사이트의 해당 기능 메뉴가 열립니다.`;
  }

  function jump(targetSection, subject) {
    currentSite = subject; currentItem = '';
    try { const u = new URL(location.href); u.searchParams.set('site', subject); u.searchParams.delete('item'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch {}
    window.EKODIAdminPanels?.activate?.(targetSection);
  }

  async function show(target) {
    section = target;
    const fn = siteFunctionBySection(target);
    const compare = target === SITE_FUNCTION_COMPARE_SECTION;
    titleBox.textContent = compare ? '사이트×기능 비교표' : fn ? fn.title : '사이트별 전체 기능';
    descBox.textContent = compare ? '사이트마다 어떤 기능의 사이트관리 메뉴가 몇 개 있는지 한눈에 봅니다.'
      : fn ? `${fn.description} · 사이트를 고르면 그 사이트 마이페이지 「사이트관리」의 같은 화면이 아래에 열립니다.`
        : '사이트를 고르면 그 사이트 마이페이지 「사이트관리」의 모든 메뉴가 그대로 보입니다.';
    picker.hidden = compare; itemsBox.hidden = compare; banner.hidden = true; commonBox.hidden = true; frame.hidden = true; matrixBox.hidden = !compare;
    statusBox.textContent = '사이트관리 메뉴를 불러오는 중입니다…';
    await loadCatalog();
    if (section !== target) return;
    if (catalog?.error) {
      statusBox.textContent = catalog.error === 'NO_MEMBER_SESSION'
        ? '통합 로그인 세션이 없어 사이트관리 메뉴를 읽지 못했습니다. 아래 링크로 로그인한 뒤 새로고침을 눌러 주세요.'
        : `사이트관리 메뉴를 읽지 못했습니다(${catalog.error}). 새로고침을 눌러 다시 시도해 주세요.`;
      if (catalog.error === 'NO_MEMBER_SESSION') { const a = el('a', '', ' 통합 로그인 ↗'); a.href = `/auth/?return_to=${encodeURIComponent(location.href)}`; a.target = '_blank'; a.rel = 'noopener'; statusBox.append(a); }
      return;
    }
    if (compare) { renderMatrix(); return; }
    const wanted = readUrl();
    if (wanted.site && siteBy(wanted.site)) currentSite = wanted.site;
    renderSelect();
    if (currentSite) openSite(currentSite, { wantedItem: wanted.item || currentItem });
    else { statusBox.textContent = '이 기능의 사이트관리 메뉴가 있는 사이트가 없습니다.'; itemsBox.hidden = true; }
  }

  select.addEventListener('change', () => { currentItem = ''; openSite(select.value); });
  searchBox.addEventListener('input', () => { const before = currentSite; renderSelect(); if (currentSite && currentSite !== before) openSite(currentSite); });
  favButton.addEventListener('click', () => {
    if (!currentSite) return; const p = prefs();
    p.favorites = p.favorites.includes(currentSite) ? p.favorites.filter((s) => s !== currentSite) : [currentSite, ...p.favorites].slice(0, 20);
    savePrefs(p); favButton.setAttribute('aria-pressed', String(p.favorites.includes(currentSite))); favButton.textContent = p.favorites.includes(currentSite) ? '★' : '☆';
    renderRecent(); renderSelect();
  });
  $('[data-sf-refresh]').addEventListener('click', async () => { try { sessionStorage.removeItem(CACHE_KEY); } catch {} catalog = null; await loadCatalog(true); void show(section); });

  async function readSession() {
    const headers = new Headers(); if (adminToken()) headers.set('authorization', `Bearer ${adminToken()}`);
    const r = await fetch(SESSION_URL, { headers, cache: 'no-store' });
    if (!r.ok) throw new Error(`관리자 세션 확인 실패 (${r.status})`);
    return r.json();
  }
  function ensureNav() {
    if (!authorized || !nav) return;
    for (const id of SITE_FUNCTION_SECTIONS) {
      let button = nav.querySelector(`[data-section="${id}"]`);
      if (!button) {
        button = document.createElement('button'); button.type = 'button'; button.className = 'nav'; button.dataset.section = id;
        const label = document.createElement('span'); label.textContent = id === SITE_FUNCTION_COMPARE_SECTION ? '기능 비교표' : siteFunctionBySection(id)?.label || '사이트별 전체';
        button.append(label); nav.append(button);
      }
      button.hidden = false; button.removeAttribute('aria-hidden'); button.disabled = false;
    }
    window.dispatchEvent(new CustomEvent('ekodi-nav-changed', { detail: { section: SITE_FUNCTION_ALL_SECTION } }));
  }
  function deny() {
    authorized = false; root.dataset.ekodiSiteFnAuthorized = 'false';
    for (const id of SITE_FUNCTION_SECTIONS) nav?.querySelector(`[data-section="${id}"]`)?.remove();
    panel.hidden = true; panel.classList.add('hidden-panel');
  }
  function authorize() {
    if (authorizing) return authorizing;
    authorizing = (async () => {
      try {
        const session = await readSession();
        if (session?.role !== 'super_admin') return deny();
        authorized = true; root.dataset.ekodiSiteFnAuthorized = 'true'; ensureNav();
        const current = window.EKODIAdminPanels?.current?.();
        if (SITE_FUNCTION_SECTIONS.includes(current)) await show(current);
      } catch (error) { console.warn('[EKODI SiteFunctions] authorization check failed', error); deny(); }
    })().finally(() => { authorizing = null; });
    return authorizing;
  }
  window.addEventListener('ekodi-admin-section-changed', (event) => {
    const target = event.detail?.section;
    if (!SITE_FUNCTION_SECTIONS.includes(target)) return;
    if (!authorized) { void authorize(); return; }
    void show(target);
  });
  window.addEventListener('ekodi-admin-context-changed', (event) => {
    if (!authorized) return;
    if (event.detail?.context?.type !== 'platform') { for (const id of SITE_FUNCTION_SECTIONS) nav?.querySelector(`[data-section="${id}"]`)?.remove(); }
    else ensureNav();
  });
  void authorize();
}
