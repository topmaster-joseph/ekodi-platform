// ADMIN-MODULE-WORKBENCH-001 (2026-12-23 소유자 지시): 최고관리자 「공통모듈 AI」.
// 기능 분류 탭 → 바로 아래 모듈 탭 → 그 아래 실제 화면. 점검 상태·설명은 보이지 않고, 왼쪽 메뉴도 바뀌지 않는다.
// 화면은 새로 만들지 않는다. 사이트별 기능은 그 사이트 「사이트관리」의 같은 화면, 플랫폼 기능은 최고관리자의 같은 화면을 연다.
import { flattenSiteAdminHub } from './admin-site-functions.js';
import { fetchSiteCatalog, restoreMemberSession } from './admin-site-session.js';

const site = (...keys) => Object.freeze({ kind: 'site', keys });
const admin = (group, section) => Object.freeze({ kind: 'page', href: `/admin/${group}/${section}?embed=admin` });
const page = (path) => Object.freeze({ kind: 'page', href: `${path}?embed=admin` });
const own = () => Object.freeze({ kind: 'own' });
// 화면이 있는 모듈만 적는다. 여기에 없는 모듈은 탭에 나오지 않고 「공통·전문 모듈 점검」 목록에만 남는다.
export const MODULE_VIEWS = Object.freeze({
  auth: admin('accounts', 'admins'), permission: admin('accounts', 'access-matrix'), member: site('roster', 'members', 'access'), contacts: page('/mail/contacts/'), points: admin('services', 'points'),
  meet: own(), minutes: own(), checkin: admin('services', 'participation'), participant: site('activities', 'attendance'), 'application-reservation': admin('sites', 'community'), notification: admin('sites', 'communication'),
  live: page('/live/admin'), interpretation: page('/ai/interpreter/'), 'site-board': Object.freeze({ kind: 'pages', pages: [['에코디교회', '/church/board?embed=admin'], ['에코디선교회', '/mission/board?embed=admin']] }),
  newsletter: site('sosik'), mail: site('mail'), 'mission-trip': page('/mission/mission-trip'), petition: page('/guro/manage'),
  documents: site('documents'), edocs: site('edocs'), content: admin('services', 'common-scripture'), 'ai-content': admin('services', 'devotional'), 'ai-translation': site('languages'), 'channel-publishing': site('publishing', 'channels'),
  journal: own(), publishing: admin('services', 'books'), homepage: admin('services', 'homepage-subscriptions'),
  ai: admin('ai', 'aiops'), 'ai-automation': admin('ai', 'ai-settings'), 'auto-sales': site('growth', 'marketing'),
  ledger: site('ledger'), 'payment-receipt-confirmation': site('confirmations'), pay: admin('finance', 'finance'), funding: page('/funding/admin'), 'insurance-engine': admin('services', 'insurance'),
  data: admin('settings', 'storage'), 'ai-analysis': admin('ai', 'growth-os'), statistics: page('/stats'), trend: page('/trend'),
  'admin-engine': admin('settings', 'public-site-controls'), observability: admin('ops', 'site-health'), deployment: admin('ops', 'deployments'), audit: admin('accounts', 'audit-records'),
  'openai-integration': admin('services', 'openai'), 'external-account': admin('accounts', 'social-accounts'), 'domain-integration': admin('ops', 'domain-control'), 'external-api': admin('settings', 'ai-module-spec'),
  experience: page('/experience/'),
});
export const LEGACY_SECTION_FUNCTION = Object.freeze({ 'engine-all': 'identity', 'engine-core': 'identity', 'engine-common': 'meetings', 'engine-operations': 'operations', 'engine-professional': 'documents', 'engine-ai': 'ai', 'engine-integration': 'operations', 'engine-preview': 'preview' });
export const shortModuleName = (name = '') => String(name).replace(/ (?:모듈 AI|모듈|엔진|서비스|연동 엔진|연동)$/, '').replace(/ 연동$/, '');
export function visibleModules(group) { return (group?.modules || []).filter((id) => Object.hasOwn(MODULE_VIEWS, id)); }
// 고른 기능이 있는 사이트와, 그 사이트에서 여는 첫 화면.
export function sitesForView(sites = [], keys = []) {
  return sites.map((s) => { const items = flattenSiteAdminHub(s.groups).filter((i) => !i.top); const item = keys.map((k) => items.find((i) => i.key === k)).find(Boolean); return item ? { subject: s.subject, label: s.label || s.subject, href: item.href } : null; }).filter(Boolean);
}
// 안쪽 화면의 중복 머리글·메뉴·바닥글·대화창을 숨기고 본문만 보인다.
// UP: 기존 관리자 스타일(!important)보다 우선하게 하는 선택자 가중치.
const UP = ':not(#mwb-a):not(#mwb-b):not(#mwb-c)';
const HIDE = ['.ekodi-cg-watermark', 'nav:has([data-admin-mobile-group])', '.sidebar', '.topbar', '.admin-work-strip', '[data-admin-drawer-scrim]', '#ekodiAssistDock', '#ekodiAssistBootstrap', '.ekodi-assist-bootstrap', '.ekodi-assist', '[data-ekodi-admin-view-tabs]', '.admin-view-tabs', 'header[data-ekodi-user-header-root]', 'footer[data-ekodi-user-footer-root]', '.ekodi-user-ui-fallback-header', '.ekodi-user-footer', '.site-footer'];
export const FRAME_CSS = `html${UP},body${UP}{background:#fff!important;padding:0!important;margin:0!important;height:auto!important;min-height:0!important;overflow-y:hidden!important}
${HIDE.map((s) => s + UP).join(',')}{display:none!important;position:absolute!important;width:0!important;height:0!important;min-height:0!important;padding:0!important;border:0!important;overflow:hidden!important;visibility:hidden!important}
.app${UP},.app>main${UP},.app>main>.content${UP}{display:block!important;position:static!important;width:auto!important;max-width:none!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0!important;padding:0!important;overflow:visible!important;inset:auto!important}`;

// 안쪽 관리자 화면은 고른 메뉴로 바뀐 뒤에만 보인다(그 전에는 다른 메뉴 내용이 잠깐 비친다). 관리자 화면이 아니면 바로 보인다.
export function frameSettled(frame) {
  try {
    const view = frame.contentWindow, doc = frame.contentDocument;
    if (!doc.querySelector('#app .content') || !doc.querySelector('#loginScreen')) return true;
    if (!doc.querySelector('#loginScreen').hidden) return true;
    if (doc.documentElement.dataset.ekodiAdminReady !== 'true') return false;
    const section = view.EKODIAdminPanels?.current?.() || '';
    const shown = [...doc.querySelectorAll('.content>[data-panel]')].filter((n) => n.getClientRects().length);
    if (!section || !shown.every((n) => n.dataset.panel.split(' ').includes(section))) return false;
    return shown.length > 0 || [...doc.querySelectorAll(`[data-panel~="${section}"]`)].some((n) => n.getClientRects().length) || doc.querySelector('.content').getBoundingClientRect().height > 80;
  } catch { return true; }
}

export function mountModuleWorkbench(host, { functions, services, selected, onSelect, renderOwn }) {
  const root = document.createElement('div'); root.className = 'mwb';
  root.innerHTML = '<div class="mwb-top" role="tablist" aria-label="기능 분류"></div><div class="mwb-sub" role="tablist" aria-label="모듈"></div><div class="mwb-site" hidden></div><p class="mwb-note" role="status" aria-live="polite" hidden></p><div class="mwb-own" hidden></div><iframe class="mwb-frame" hidden></iframe>';
  host.append(root);
  const [top, sub, siteBox, note, ownBox, frame] = root.children;
  const nameOf = (id) => shortModuleName(services.find((s) => s.id === id)?.name || id);
  let current = '', ticket = 0, loads = 0, observer = null, catalog = null, lastSite = new URLSearchParams(location.search).get('site') || 'ekodi-church';
  const say = (text = '') => { note.textContent = text; note.hidden = !text; };
  const tab = (label, active, click) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(active)); b.textContent = label; b.addEventListener('click', click); return b; };
  function fit() {
    try {
      const doc = frame.contentDocument; if (!doc?.body) return;
      const height = Math.max(420, Math.min(Math.ceil(Math.max(doc.body.scrollHeight, doc.body.getBoundingClientRect().height)), 8000));
      if (Math.abs(height - frame.clientHeight) > 12) frame.style.height = `${height}px`;
    } catch {}
  }
  frame.addEventListener('load', () => {
    if (!frame.getAttribute('src')) return;
    try {
      const view = frame.contentWindow, doc = frame.contentDocument;
      const sheet = new view.CSSStyleSheet(); sheet.replaceSync(FRAME_CSS); doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      observer?.disconnect(); observer = new ResizeObserver(fit); observer.observe(doc.body);
    } catch {}
    const mine = ++loads, began = Date.now();
    (function reveal() {
      if (mine !== loads) return;
      if (!frameSettled(frame) && Date.now() - began < 12000) { setTimeout(reveal, 120); return; }
      say(''); frame.classList.remove('loading'); fit(); for (const ms of [300, 1200, 3000, 6000]) setTimeout(fit, ms);
    })();
  });
  function openFrame(href, title) {
    frame.hidden = false; frame.title = title; frame.style.height = '520px'; frame.classList.add('loading'); say('여는 중입니다.');
    // 주소 이력에 쌓이지 않게 바꿔 끼운다(뒤로 가기가 안쪽 화면에서 헤매지 않는다).
    try { frame.contentWindow.location.replace(href); frame.setAttribute('src', href); } catch { frame.setAttribute('src', href); }
  }
  const remember = () => { try { const u = new URL(location.href); if (lastSite && !siteBox.hidden) u.searchParams.set('site', lastSite); else u.searchParams.delete('site'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch {} };
  function pickSite(rows, title) {
    siteBox.hidden = false; const label = document.createElement('label'); label.textContent = '사이트 ';
    const select = document.createElement('select'); for (const row of rows) { const o = document.createElement('option'); o.value = row.subject; o.textContent = row.label; select.append(o); }
    select.value = rows.some((r) => r.subject === lastSite) ? lastSite : rows[0].subject;
    const open = () => { const row = rows.find((r) => r.subject === select.value); lastSite = row.subject; remember(); openFrame(row.href, `${row.label} ${title}`); };
    select.addEventListener('change', open); label.append(select); siteBox.replaceChildren(label); open();
  }
  // 회의록 「열기」: 새 창이 아니라 바로 아래에서 그 사이트 회의록을 연다.
  ownBox.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href$="/admin/minutes"]'); if (!link || event.ctrlKey || event.metaKey) return;
    event.preventDefault(); openFrame(`${link.getAttribute('href')}?embed=my`, '회의록'); frame.scrollIntoView({ block: 'nearest' });
  });
  async function show(id) {
    const mine = ++ticket, view = MODULE_VIEWS[id]; current = id;
    siteBox.hidden = true; siteBox.replaceChildren(); ownBox.hidden = true; ownBox.replaceChildren(); frame.hidden = true; say('');
    if (view.kind === 'page') { remember(); openFrame(view.href, nameOf(id)); return; }
    if (view.kind === 'pages') { pickSite(view.pages.map(([label, href]) => ({ subject: href.split('/')[1], label, href })), nameOf(id)); return; }
    if (view.kind === 'own') { remember(); ownBox.hidden = false; renderOwn(id, ownBox); return; }
    say('사이트를 불러오는 중입니다.');
    if (!catalog?.sites?.length) catalog = await fetchSiteCatalog();
    if (mine !== ticket) return;
    if (catalog.error === 'NO_MEMBER_SESSION') { say(restoreMemberSession(ownBox.parentElement) ? '로그인 상태를 자동으로 되살리는 중입니다.' : '로그인이 풀려 있습니다. 로그아웃한 뒤 다시 로그인해 주세요.'); return; }
    if (catalog.error) { say('사이트 목록을 불러오지 못했습니다. 탭을 다시 눌러 주세요.'); return; }
    const rows = sitesForView(catalog.sites, view.keys);
    if (!rows.length) { say('이 기능을 쓰는 사이트가 아직 없습니다.'); return; }
    pickSite(rows, nameOf(id));
  }
  function select(id, { force = false } = {}) {
    const groups = functions.filter((g) => visibleModules(g).length);
    const group = groups.find((g) => visibleModules(g).includes(id)) || groups[0];
    const target = visibleModules(group).includes(id) ? id : visibleModules(group)[0];
    top.replaceChildren(...groups.map((g) => tab(g.label, g === group, () => select(g === group ? target : visibleModules(g)[0], { force: g === group }))));
    sub.replaceChildren(...visibleModules(group).map((m) => tab(nameOf(m), m === target, () => select(m, { force: true }))));
    for (const row of [top, sub]) { const on = row.querySelector('[aria-selected="true"]'); if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - 24; }
    if (target === current && !force) return;
    onSelect(target); void show(target);
  }
  select(selected);
  return Object.freeze({ select, current: () => current, root });
}
