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
  // Captured before the admin modules rewrite location.hash to '#insurance'.
  const initialHash = location.hash.replace(/^#/, '');
  /* SITE-ADMIN-INSURANCE-MY-001 (2026-12-28 owner): this screen lives in the 에코디보험 My page 「사이트관리」 tab.
   * Opened on its own, it keeps the central-admin handoff (same tab sessionStorage, which the same-origin
   * frame shares) and moves to /insurance/?view=my&tab=site. Inside that frame it shows only the content.
   * ?full=1 keeps the standalone screen. */
  const embedded = (() => { try { return window.self !== window.top && window.top.location.origin === location.origin; } catch { return false; } })();
  const SUBS = { duty: ['due', 'conn'], consult: ['new', 'working', 'contacted', 'closed', 'all'], practice: ['rel', 'conn'], advisor: ['site', 'wonder'], network: ['partner', 'catalog'], support: ['links', 'share', 'notices', 'i18n', 'checks'] };
  function myPageTarget() {
    const m = /(?:^|&)t=([a-z]+)(?:\.([a-z0-9]+))?/.exec(initialHash);
    const subs = m && SUBS[m[1]];
    const key = subs ? `${m[1]}-${m[2] && subs.includes(m[2]) ? m[2] : subs[0]}` : '';
    return `/insurance/?view=my&tab=site${key ? `&admin=${key}` : ''}`;
  }
  if (embedded) document.documentElement.dataset.insEmbed = 'my';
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
    if (embedded) $('insAdminLogin').target = '_top';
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

  /* INS-ADMIN-TABS-001: one screen, 대메뉴 → 소메뉴 tabs instead of one long scroll.
   * The modules keep rendering their own cards; this layer only tags them and
   * shows the selected part. Deep link: /insurance/admin#t=support.notices */
  const MENU = [
    { id: 'duty', label: '의무보험', subs: [['due', '기한·체크리스트'], ['conn', '보험사 연결상태']] },
    { id: 'consult', label: '상담관리', subs: [['new', '신규'], ['working', '확인중'], ['contacted', '연락완료'], ['closed', '종료'], ['all', '전체']] },
    { id: 'practice', label: '보험업무', subs: [['rel', '보험사·GA 관계'], ['conn', '업무 연결']] },
    { id: 'advisor', label: '설계사 사이트', subs: [['site', '내 설계사 사이트'], ['wonder', '본사 원더 업무']] },
    { id: 'network', label: '제휴·상품', subs: [['partner', '제휴사'], ['catalog', '상품자료']] },
    { id: 'support', label: '고객지원', subs: [['links', '업무별 공식 링크'], ['share', '안내문 공유'], ['notices', '공지사항'], ['i18n', '다국어 현황'], ['checks', '지원센터 점검']] }
  ];
  const view = { main: 'consult', sub: { duty: 'due', consult: 'new', practice: 'rel', advisor: 'site', network: 'partner', support: 'links' } };
  function readHash() {
    const m = /(?:^|&)t=([a-z]+)(?:\.([a-z0-9]+))?/.exec(initialHash);
    const main = m && MENU.find((x) => x.id === m[1]);
    if (!main) return;
    view.main = main.id;
    if (m[2] && main.subs.some(([id]) => id === m[2])) view.sub[main.id] = m[2];
  }
  function mark(node, main, sub) { if (!node) return; node.dataset.insMain = main; if (sub) node.dataset.insSub = `${main}:${sub}`; }
  function tag(section) {
    for (const node of section.children) {
      if (node.dataset.insMain) continue;
      if (node.matches('.insurance-practice-card')) {
        mark(node, 'practice');
        const parts = node.querySelectorAll('.insurance-practice-columns > section'), more = node.querySelectorAll('.insurance-practice-actions > details');
        mark(parts[0], 'practice', 'rel'); mark(more[0], 'practice', 'rel'); mark(parts[1], 'practice', 'conn'); mark(more[1], 'practice', 'conn');
        for (const d of more) d.open = true;
      } else if (node.matches('.insurance-advisor-profile-card')) {
        mark(node, 'advisor');
        for (const part of node.children) mark(part, 'advisor', part.matches('.wonder-work-hub') ? 'wonder' : 'site');
      } else if (node.matches('.insurance-network-card')) {
        mark(node, 'network');
        const parts = node.querySelectorAll('.insurance-network-grid > section');
        mark(parts[0], 'network', 'partner'); mark(parts[1], 'network', 'catalog');
      } else if (node.matches('.insurance-obligations-card')) {
        mark(node, 'duty');
        for (const part of node.children) { if (part.matches('.ob-due')) mark(part, 'duty', 'due'); else if (part.matches('.ob-conn')) mark(part, 'duty', 'conn'); }
      } else if (node.matches('#insuranceSupportAdmin')) {
        mark(node, 'support');
      } else {
        mark(node, 'consult');
      }
    }
  }
  function apply(section, nav) {
    tag(section);
    const main = MENU.find((x) => x.id === view.main), sub = view.sub[main.id];
    for (const node of section.querySelectorAll('[data-ins-main]')) {
      const off = node.dataset.insMain !== main.id || (node.dataset.insSub && node.dataset.insSub !== `${main.id}:${sub}`);
      node.classList.toggle('ins-tab-off', Boolean(off));
    }
    for (const b of nav.querySelectorAll('[data-ins-main-tab]')) b.setAttribute('aria-selected', String(b.dataset.insMainTab === main.id));
    for (const b of nav.querySelectorAll('[data-ins-view]')) b.setAttribute('aria-selected', String(b.dataset.insView === `${main.id}.${sub}`));
    const subBar = nav.querySelector('.ins-admin-subtabs');
    subBar.replaceChildren(...main.subs.map(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.insSubTab = id; b.textContent = label;
      b.setAttribute('aria-selected', String(id === sub));
      b.addEventListener('click', () => { view.sub[main.id] = id; go(section, nav); });
      return b;
    }));
    if (main.id === 'consult') {
      const filter = document.getElementById('insuranceAdminFilter');
      if (filter && filter.value !== sub) { filter.value = sub; filter.dispatchEvent(new Event('change')); }
    }
    if (main.id === 'support') {
      const button = section.querySelector(`[data-ins-support-tab="${sub}"]`);
      if (button && button.getAttribute('aria-selected') !== 'true') button.click();
    }
  }
  function go(section, nav) {
    apply(section, nav);
    history.replaceState(null, document.title, `${location.pathname}${location.search}#t=${view.main}.${view.sub[view.main]}`);
  }
  function installTabs() {
    const section = document.getElementById('insuranceAdminSection');
    if (!section || document.getElementById('insAdminTabs')) return Boolean(section);
    readHash();
    const nav = document.createElement('div');
    nav.id = 'insAdminTabs'; nav.className = 'ins-admin-tabs';
    const mainBar = document.createElement('div');
    mainBar.className = 'ins-admin-maintabs'; mainBar.setAttribute('role', 'tablist'); mainBar.setAttribute('aria-label', '보험 관리 대메뉴');
    for (const item of MENU) {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.insMainTab = item.id; b.textContent = item.label;
      b.addEventListener('click', () => { view.main = item.id; go(section, nav); window.scrollTo({ top: 0 }); });
      mainBar.append(b);
    }
    const subBar = document.createElement('div');
    subBar.className = 'ins-admin-subtabs'; subBar.setAttribute('role', 'tablist'); subBar.setAttribute('aria-label', '소메뉴');
    // Hidden one-click views (대메뉴.소메뉴) for the My page 「사이트관리」 hub, which presses them inside this frame.
    const views = document.createElement('div');
    views.className = 'ins-admin-views'; views.hidden = true;
    for (const item of MENU) for (const [id, label] of item.subs) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.insView = `${item.id}.${id}`; b.textContent = `${item.label} · ${label}`;
      b.addEventListener('click', () => { view.main = item.id; view.sub[item.id] = id; go(section, nav); });
      views.append(b);
    }
    nav.append(mainBar, subBar, views);
    section.before(nav);
    const heading = section.querySelector('.insurance-admin-head h2'); if (heading) heading.textContent = '상담요청';
    document.getElementById('insAdminApp').classList.add('ins-tabbed');
    let queued = false;
    new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; apply(section, nav); }); }).observe(section, { childList: true });
    go(section, nav);
    return true;
  }
  async function mount(who) {
    $('insAdminGate').hidden = true; $('insAdminApp').hidden = false; $('insAdminLogout').hidden = false;
    $('insAdminLogout').title = who.email;
    // The modules resolve their stylesheets relative to the page; serve them from /admin/.
    for (const name of ['insurance-admin', 'insurance-network-admin', 'insurance-advisor-admin', 'insurance-practice-admin', 'insurance-support-admin', 'insurance-obligations-admin']) {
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
    if (!installTabs()) setTimeout(installTabs, 150);
  }
  async function boot() {
    takeHandoff();
    if (!embedded && !new URLSearchParams(location.search).has('full')) { location.replace(myPageTarget()); return; }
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
