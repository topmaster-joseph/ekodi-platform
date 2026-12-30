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
  siteFunctionBySection, siteFunctionItems, siteFunctionGroups, sitesForFunction, siteFunctionMatrix, orderSitesByPreference, commonSectionForFunction,
} from './admin-site-functions.js';
import { fetchSiteCatalog, restoreMemberSession } from './admin-site-session.js';

const MODULE_ID = 'ekodiSiteFunctionHub';
const SESSION_URL = 'https://ekodi.kr/api/session';
const ADMIN_TOKEN_KEY = 'ekodi-auth-token';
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
.ekodi-sf-common{font-size:12px;color:var(--admin-secondary,#66768a)}.ekodi-sf-common button{font:inherit;font-size:12px;color:#1d4ed8;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline}
.ekodi-sf-note{font-size:12px;color:var(--admin-secondary,#66768a);margin:0}
.ekodi-sf-table{width:100%;border-collapse:collapse;font-size:13px;background:var(--ekodi-ui-surface,#fff)}
.ekodi-sf-table th,.ekodi-sf-table td{padding:6px 8px;border-bottom:1px solid var(--admin-border,#e5e7eb);text-align:left;white-space:nowrap}
.ekodi-sf-table td button{font:inherit;font-size:13px;min-width:30px;padding:2px 8px;border-radius:7px;border:1px solid #0f766e;background:#fff;color:#0f766e;cursor:pointer}
.ekodi-sf-table td.zero{color:#c0c7d0}.ekodi-sf-wrap{overflow-x:auto}
.ekodi-sf-frame{display:block;width:100%;height:calc(100dvh - 150px);min-height:560px;border:0;background:var(--ekodi-ui-surface,#fff)}
@media(max-width:760px){.ekodi-sf-head h2{font-size:18px}}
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
    <p class="ekodi-sf-common" data-sf-common hidden></p>
    <div data-sf-hub hidden></div>
    <div class="ekodi-sf-wrap" data-sf-matrix hidden></div>
    <p class="ekodi-sf-note" data-sf-status></p>`;
  content?.append(panel);

  const $ = (sel) => panel.querySelector(sel);
  const titleBox = $('[data-sf-title]'), descBox = $('[data-sf-desc]'), picker = $('[data-sf-picker]');
  const searchBox = $('[data-sf-search]'), select = $('[data-sf-site]'), favButton = $('[data-sf-fav]');
  const recentBox = $('[data-sf-recent]'), banner = $('[data-sf-banner]'), hubBox = $('[data-sf-hub]');
  const commonBox = $('[data-sf-common]'), matrixBox = $('[data-sf-matrix]'), statusBox = $('[data-sf-status]');

  let authorized = false; let authorizing = null; let catalog = null; let loading = null;
  let section = ''; let currentSite = ''; let currentItem = '';

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  function prefs() { try { const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); return { favorites: Array.isArray(p.favorites) ? p.favorites.slice(0, 20) : [], recent: Array.isArray(p.recent) ? p.recent.slice(0, 8) : [] }; } catch { return { favorites: [], recent: [] }; } }
  function savePrefs(p) { try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch {} }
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
      catalog = await fetchSiteCatalog();
      if (!catalog.error) { try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: catalog })); } catch {} }
      return catalog;
    })().finally(() => { loading = null; });
    return loading;
  }

  // SITE-ADMIN-SAME-DESIGN-001 (2026-12-26 소유자 지시): 메뉴 줄과 화면은 여기서 따로 그리지 않고, 각 사이트 마이페이지
  // 「사이트관리」가 쓰는 부품(/shell/site-admin-hub.js·css)을 그대로 불러 같은 디자인·같은 동작으로 연다.
  let hubReady = null;
  function loadHub() {
    if (window.EKODISiteAdminHub?.mount) return Promise.resolve(window.EKODISiteAdminHub);
    if (!hubReady) {
      hubReady = new Promise((resolve, reject) => {
        const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/shell/site-admin-hub.css?v=20261226-1'; document.head.append(css);
        const js = document.createElement('script'); js.src = '/shell/site-admin-hub.js?v=20261230-1';
        js.onload = () => (window.EKODISiteAdminHub?.mount ? resolve(window.EKODISiteAdminHub) : reject(new Error('SITE_HUB_UNAVAILABLE')));
        js.onerror = () => reject(new Error('SITE_HUB_UNAVAILABLE'));
        document.head.append(js);
      }).catch((error) => { hubReady = null; throw error; });
    }
    return hubReady;
  }

  // ADMIN-SITE-REAL-SCREEN-001 (2026-12-27 소유자 지시): 서버 메뉴 목록을 다시 그리면 사이트가 자기 화면에서 묶거나 더한 메뉴
  // (교회의 예배·출결·교인 묶음, 진행화면 등)가 빠져 실제와 달라진다. 그래서 그 사이트의 실제 「사이트관리」 화면을 그대로 연다.
  // 자체 사이트관리 화면이 없거나 열리지 않으면 false 를 돌려주고, 부르는 쪽이 예전 방식(메뉴 목록)으로 보인다.
  function realScreenUrl(site, item) {
    try {
      const u = new URL(site.siteEntry, location.origin);
      if (u.origin !== location.origin || u.searchParams.get('tab') !== 'site') return '';
      if (item) u.searchParams.set('admin', item);
      u.searchParams.set('embed', 'admin');
      return u.pathname + u.search;
    } catch { return ''; }
  }
  function openRealScreen(host, src) {
    return new Promise((resolve) => {
      const frame = el('iframe', 'ekodi-sf-frame'); frame.title = '사이트관리 화면';
      frame.setAttribute('allow', 'clipboard-write; fullscreen; autoplay');
      let done = false; let sheetDoc = null; let last = '';
      const finish = (ok) => { if (done) return; done = true; clearTimeout(timer); if (!ok) frame.remove(); else frame.style.visibility = ''; resolve(ok); };
      const timer = setTimeout(() => finish(false), 20000);
      // 사이트 머리글·바닥글·마이페이지 탭은 숨기고 「사이트관리」 부분만 남긴다.
      const isolate = () => {
        let d; try { d = frame.contentDocument; } catch { return; }
        const hub = d?.querySelector('[data-ekodi-site-admin-hub]');
        if (!hub?.querySelector('.ekodi-admin-hub__groups button') || hub.closest('[hidden]')) return;
        if (sheetDoc !== d) { const sheet = new frame.contentWindow.CSSStyleSheet(); sheet.replaceSync('[data-ekodi-admin-frame-hide]{display:none!important}body{padding-top:0!important}'); d.adoptedStyleSheets = [...d.adoptedStyleSheets, sheet]; sheetDoc = d; }
        for (let n = hub.closest('[role="tabpanel"]') || hub; n && n !== d.body; n = n.parentElement) {
          for (const s of n.parentElement?.children || []) if (s !== n && !/^(SCRIPT|STYLE|LINK|DIALOG|TEMPLATE)$/.test(s.tagName) && !s.hasAttribute('data-ekodi-admin-frame-hide')) { s.setAttribute('data-ekodi-admin-frame-hide', ''); s.style.setProperty('display', 'none', 'important'); }
        }
        const key = new URL(frame.contentWindow.location.href).searchParams.get('admin') || '';
        if (key && key !== last) { last = key; selected({ key }); }
        finish(true);
      };
      frame.addEventListener('load', () => {
        try {
          const d = frame.contentDocument; if (!d?.body) return finish(false);
          let queued = false;
          new frame.contentWindow.MutationObserver(() => { if (queued) return; queued = true; setTimeout(() => { queued = false; isolate(); }, 60); })
            .observe(d.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-selected'] });
          isolate();
        } catch { finish(false); }
      });
      frame.style.visibility = 'hidden'; frame.src = src; host.replaceChildren(frame);
    });
  }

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
      const o = el('option', '', r.available ? r.label : `${r.label} (해당 기능 없음)`);
      o.value = r.subject; o.disabled = !r.available; select.append(o);
    }
    if (!rows.some((r) => r.subject === currentSite && r.available)) currentSite = rows.find((r) => r.available)?.subject || '';
    select.value = currentSite;
    return rows;
  }

  function selected(item) {
    currentItem = item.key;
    const flat = siteFunctionItems(siteBy(currentSite)).find((i) => i.key === item.key);
    const common = flat?.commonSection || commonSectionForFunction(fnId());
    commonBox.replaceChildren();
    if (common) {
      commonBox.append('모든 사이트에 함께 적용되는 공통설정: ');
      const b = el('button', '', `${COMMON_LABELS[common] || common} ↗`); b.type = 'button'; b.addEventListener('click', () => goCommon(common));
      commonBox.append(b);
    }
    commonBox.hidden = !common;
    writeUrl();
  }

  async function openSite(subject, { wantedItem = '' } = {}) {
    const site = siteBy(subject); if (!site) return;
    currentSite = subject; select.value = subject;
    const p = prefs(); p.recent = [subject, ...p.recent.filter((s) => s !== subject)].slice(0, 8); savePrefs(p);
    favButton.setAttribute('aria-pressed', String(p.favorites.includes(subject))); favButton.textContent = p.favorites.includes(subject) ? '★' : '☆';
    renderRecent();
    const items = siteFunctionItems(site, fnId());
    banner.replaceChildren();
    banner.append(el('span', '', `「${site.label}」 사이트관리 · 최고관리자로 열람 중`));
    if (site.siteEntry) { const a = el('a', '', '사이트에서 열기 ↗'); a.href = site.siteEntry; a.target = '_blank'; a.rel = 'noopener'; banner.append(a); }
    banner.hidden = false;
    const host = el('section'); hubBox.replaceChildren(host); hubBox.hidden = !items.length;
    if (!items.length) { commonBox.hidden = true; statusBox.textContent = `「${site.label}」에는 이 기능의 사이트관리 메뉴가 없습니다.`; currentItem = ''; writeUrl(); return; }
    const real = realScreenUrl(site, wantedItem || (fnId() ? (items.find((i) => ['services', 'chrome', 'design'].includes(i.key)) || items.find((i) => !['overview', 'home'].includes(i.key)))?.key || '' : ''));
    if (real) {
      statusBox.textContent = `「${site.label}」의 실제 사이트관리 화면을 여는 중입니다…`;
      const opened = await openRealScreen(host, real);
      if (!host.isConnected) return;
      if (opened) { statusBox.textContent = ''; return; }
      host.replaceChildren();
    }
    statusBox.textContent = real ? '실제 화면을 열지 못해 메뉴 목록으로 표시합니다. 위 「사이트에서 열기」로도 볼 수 있습니다.' : '';
    try {
      const hub = await loadHub();
      if (!host.isConnected) return;
      hub.mount(host, { platformAdmin: true, adminHub: { groups: siteFunctionGroups(site, fnId()), aliases: site.aliases || {} } }, { subject: site.subject, syncUrl: false, wanted: wantedItem, onSelect: selected });
      // 패널이 아직 펼쳐지기 전이라도 첫 화면을 준비한다.
      host.__ekodiHubOpenFirst?.();
    } catch { statusBox.textContent = '사이트관리 화면을 불러오지 못했습니다. 새로고침을 눌러 다시 시도해 주세요.'; }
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
      : fn ? `${fn.description} · 사이트를 고르면 그 사이트의 실제 「사이트관리」 화면이 이 기능부터 열립니다.`
        : '사이트를 고르면 그 사이트 마이페이지 「사이트관리」의 모든 메뉴가 그대로 보입니다.';
    picker.hidden = compare; hubBox.hidden = true; banner.hidden = true; commonBox.hidden = true; matrixBox.hidden = !compare;
    statusBox.textContent = '사이트관리 메뉴를 불러오는 중입니다…';
    await loadCatalog();
    if (section !== target) return;
    if (catalog?.error === 'NO_MEMBER_SESSION' && restoreMemberSession(statusBox.parentElement)) { statusBox.textContent = '로그인 상태를 자동으로 되살리는 중입니다.'; return; }
    if (catalog?.error) {
      statusBox.textContent = catalog.error === 'NO_MEMBER_SESSION'
        ? '로그인 세션이 없어 사이트관리 메뉴를 읽지 못했습니다. 아래 링크로 로그인한 뒤 새로고침을 눌러 주세요.'
        : `사이트관리 메뉴를 읽지 못했습니다(${catalog.error}). 새로고침을 눌러 다시 시도해 주세요.`;
      if (catalog.error === 'NO_MEMBER_SESSION') { const a = el('a', '', ' 로그인 ↗'); a.href = `/auth/?return_to=${encodeURIComponent(location.href)}`; a.target = '_blank'; a.rel = 'noopener'; statusBox.append(a); }
      return;
    }
    if (compare) { renderMatrix(); return; }
    const wanted = readUrl();
    if (wanted.site && siteBy(wanted.site)) currentSite = wanted.site;
    renderSelect();
    if (currentSite) void openSite(currentSite, { wantedItem: wanted.item || currentItem });
    else { statusBox.textContent = '이 기능의 사이트관리 메뉴가 있는 사이트가 없습니다.'; }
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
