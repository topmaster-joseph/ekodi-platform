// SITE-MYPAGE-TABS-001 (2026-12-19 소유자 지시)
// 모든 사이트: 로그인하면 그 사이트 마이페이지. 고정 메뉴 밖의 메뉴는 권한에 따라 마이페이지 구분 탭으로:
// [{사이트} 마이페이지 · 등급] [전체관리(최고관리자)] [사이트관리(사이트 관리 권한)] — 탭 아래에 바로 열리고 머리글·바닥글은 그대로.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  siteMyPageUrl, siteRoleLabel, siteAdminHubMenuForSite, PLATFORM_ADMIN_MY_MENU, platformAdminMyMenu, SITE_MYPAGE_VERSION,
} from '../site-member-menu.js';
import { handleSiteChromeApi, siteMyPageProjection } from '../site-chrome-runtime.js';
import { siteMyPageTabsForUrl, allowScriptInCsp } from '../site-member-menu-guarantee.js';
import { SITE_ADMIN_FRAME_ROOT } from '../platform-security-policy.js';
import { ADMIN_MENUS, ADMIN_MENU_GROUPS } from '../admin-menu-registry.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('마이페이지 주소: 자체 마이페이지가 있으면 그 화면, 없으면 그 사이트 주소 + ?view=my (머리글·바닥글 유지)', () => {
  assert.equal(siteMyPageUrl('ekodi-church', '/ekodichurch'), '/ekodichurch/my/');
  assert.equal(siteMyPageUrl('ekodimission', '/ekodimission'), '/ekodimission/my/');
  assert.equal(siteMyPageUrl('cgma', '/cgma'), '/cgma/my/');
  assert.equal(siteMyPageUrl('gongbang', '/gongbang'), '/gongbang/my/', '공방 「내 공방」 화면');
  assert.equal(siteMyPageUrl('singles', '/singles'), '/singles/my/');
  // SITE-MYPAGE-PERSONAL-001: 모듈·전문기능 사이트(인쇄 등)·허브는 사이트 마이페이지가 없어 통합 계정 화면으로.
  assert.equal(siteMyPageUrl('print', '/print'), '/print/?view=my');
  assert.equal(siteMyPageUrl('pyeonggongmok', '/pyeonggongmok'), '/pyeonggongmok/?view=my');
  assert.equal(siteMyPageUrl('mnubiz', '/mnubiz'), '/mnubiz/?view=my');
  assert.equal(siteMyPageUrl('ekodi-biz', '/ekodibiz'), '/ekodibiz/?view=my');
  for (const bad of ['', '/admin', '//evil.example', 'https://evil.example', '/auth', '/my', '/a b']) assert.equal(siteMyPageUrl('x', bad), '/my/', bad);
});

test('등급 표시: 최고관리자·사이트관리자·교회 역할, 모르면 회원', () => {
  assert.equal(siteRoleLabel('', { platformAdmin: true }), '최고관리자');
  assert.equal(siteRoleLabel('tenant_admin'), '사이트관리자');
  assert.equal(siteRoleLabel('senior_pastor'), '담임목사');
  assert.equal(siteRoleLabel('church_treasurer'), '재정 담당');
  assert.equal(siteRoleLabel(''), '회원');
  assert.equal(siteRoleLabel('nonsense'), '회원');
});

test('사이트관리 탭 메뉴: 등록 사이트는 기존 전용메뉴, 그 밖의 사이트는 관리 권한이 있을 때만 그 사이트 관리자 화면', () => {
  const church = siteAdminHubMenuForSite('ekodi-church', { platformAdmin: true, adminRoot: '/ekodichurch/admin' });
  assert.ok(church.groups.length > 1, 'church keeps its registered dedicated menus');
  assert.equal(church.commonHref, '/ekodichurch/admin/services');

  const gongbang = siteAdminHubMenuForSite('gongbang', { canManage: true, adminRoot: '/gongbang/admin', label: '에코디공방' });
  assert.deepEqual(gongbang.groups, [{ id: 'site-admin', label: '사이트관리', items: [{ key: 'home', label: '관리자 화면', href: '/gongbang/admin', top: false }] },
    { id: 'common-admin', label: '공통 관리', items: [['edocs', '전자문서 · 서명'], ['documents', '문서함'], ['services', '서비스설정']].map(([key, label]) => ({ key, label, href: `/gongbang/admin/${key}?embed=my`, top: false })) }]);
  assert.equal(gongbang.label, '에코디공방');
  assert.equal(gongbang.version, SITE_MYPAGE_VERSION);
  for (const i of gongbang.groups.flatMap((g) => g.items)) assert.ok(SITE_ADMIN_FRAME_ROOT.test(new URL(i.href, 'https://ekodi.kr').pathname), i.href);

  assert.equal(siteAdminHubMenuForSite('gongbang', { adminRoot: '/gongbang/admin' }), null, '권한 없으면 탭 없음(기본 거부)');
  assert.equal(siteAdminHubMenuForSite('gongbang', { canManage: true, adminRoot: '' }), null);
  assert.equal(siteAdminHubMenuForSite('gongbang', { canManage: true, adminRoot: '//evil/admin' }), null);
  assert.equal(siteAdminHubMenuForSite('gongbang', { canManage: true, adminRoot: '/gongbang/settings' }), null);

  const biz = siteAdminHubMenuForSite('ekodi-biz', { role: 'tenant_admin', canManage: true, adminRoot: '/ekodibiz/admin' });
  assert.deepEqual(biz.groups.map((g) => g.id), ['site-admin', 'biz', 'participation', 'newsletter'], '비즈 전용메뉴·참여관리·소식지 관리도 탭으로');
  const cgma = siteAdminHubMenuForSite('cgma', { platformAdmin: true, adminRoot: '/cgma/admin' });
  assert.deepEqual(cgma.groups.map((g) => g.id), ['site-admin'], '상인회 전용 업무 탭은 상인회 마이페이지 본문에 이미 있어 겹치지 않는다');
  const accountant = siteAdminHubMenuForSite('ekodi-biz', { role: 'accountant', canManage: false, adminRoot: '/ekodibiz/admin' });
  assert.equal(accountant, null, '사이트 관리 권한 없는 역할에는 사이트관리 탭이 없다');
});

test('전체관리 탭 메뉴는 최고관리자 화면 등록표(admin-menu-registry)와 같은 그룹·이름·주소', () => {
  assert.equal(platformAdminMyMenu({ platformAdmin: false }), null);
  assert.equal(platformAdminMyMenu({ platformAdmin: true }), PLATFORM_ADMIN_MY_MENU);
  assert.deepEqual(PLATFORM_ADMIN_MY_MENU.map((g) => g.id), ADMIN_MENU_GROUPS.map((g) => g.id));
  for (const g of PLATFORM_ADMIN_MY_MENU) {
    const group = ADMIN_MENU_GROUPS.find((x) => x.id === g.id);
    assert.equal(g.label, group.labels.ko, g.id);
    const expected = ADMIN_MENUS.filter((m) => m.group === g.id && (!m.siteClass || m.id === 'site-class-all')).map((m) => m.id).sort();
    assert.deepEqual(g.items.map((i) => i.id).sort(), expected, `${g.id}: 등록표의 메뉴를 빠짐없이`);
    for (const item of g.items) {
      const menu = ADMIN_MENUS.find((m) => m.id === item.id);
      assert.equal(item.label, menu.labels.ko, item.id);
      assert.equal(item.href, `/admin/${menu.group}/${menu.sections[0]}`, item.id);
    }
  }
});

test('마이페이지 정보(view=my): 등급·사이트관리·전체관리를 권한대로', () => {
  const admin = siteMyPageProjection({ subjectKey: 'gongbang', label: '에코디공방', platformAdmin: true, canManage: true, adminRoot: '/gongbang/admin', myUrl: '/gongbang/?view=my' });
  assert.equal(admin.myPage.roleLabel, '최고관리자');
  assert.equal(admin.myPage.label, '에코디공방');
  assert.ok(admin.adminHub && admin.platformMenu);
  const member = siteMyPageProjection({ subjectKey: 'gongbang', label: '에코디공방', role: '', adminRoot: '/gongbang/admin' });
  assert.equal(member.myPage.roleLabel, '회원');
  assert.equal(member.adminHub, null);
  assert.equal(member.platformMenu, null);
  const registered = siteMyPageProjection({ subjectKey: 'mnubiz', label: 'mnubiz', role: '' });
  assert.equal(registered.myPage.label, '경영동문회', '등록된 사이트 이름을 쓴다');
});

const USER = { id: 'u-1', email: 'member@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' };
function fakeDb({ grantRole = null } = {}) {
  return { prepare(sql) { let args = []; const stmt = {
    bind(...v) { args = v; return stmt; },
    async first() {
      if (/FROM customer_tenants WHERE slug=/.test(sql)) return args[0] === 'ekodi-church' ? { id: 't-church', slug: 'ekodi-church', name: '에코디교회', domain: null, status: 'active' } : null;
      if (/FROM customer_access_grants/.test(sql)) return grantRole ? { role: grantRole, enabled: 1 } : null;
      return null;
    }, async all() { return { results: [] }; }, async run() { return {}; } }; return stmt; } };
}
async function access({ subject, view = 'my', platformAdmin = false, grantRole = null, contexts = [] }) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const href = String(url); const reply = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
    if (href.endsWith('/auth/v1/user')) return reply(USER);
    if (href.includes('/access-api/platform-authority')) return reply({ ok: true, platformAdmin });
    if (href.includes('current_site_activity_contexts')) return reply(contexts);
    if (href.includes('church-pastor-api')) return reply({ ok: false });
    if (href.includes('store_user_site_admin_snapshot')) return new Response('{}', { status: 403 });
    throw new Error('unexpected ' + href);
  };
  try {
    const q = view ? `&view=${view}` : '';
    const r = await handleSiteChromeApi(new Request(`https://ekodi.kr/v1/site-chrome/access?subject_key=${subject}${q}`, { headers: { authorization: 'Bearer t' } }), { DB: fakeDb({ grantRole }) });
    return { status: r.status, body: await r.json() };
  } finally { globalThis.fetch = original; }
}

test('권한 서버: 최고관리자는 어느 사이트에서나 세 탭, 일반 회원은 마이페이지만', async () => {
  const superAdmin = await access({ subject: 'gongbang', platformAdmin: true });
  assert.equal(superAdmin.status, 200);
  assert.equal(superAdmin.body.myUrl, '/gongbang/my/');
  assert.equal(superAdmin.body.myPage.roleLabel, '최고관리자');
  assert.equal(superAdmin.body.adminHub.groups[0].items[0].href, '/gongbang/admin');
  assert.equal(superAdmin.body.platformMenu.length, ADMIN_MENU_GROUPS.length);

  const member = await access({ subject: 'gongbang' });
  assert.equal(member.body.myPage.roleLabel, '회원');
  assert.equal(member.body.adminHub, null);
  assert.equal(member.body.platformMenu, null);
  assert.equal(member.body.canManage, false);

  const siteManager = await access({ subject: 'gongbang', contexts: [{ tenant: 'gongbang', authorization_role: 'tenant_admin' }] });
  assert.equal(siteManager.body.canManage, true);
  assert.equal(siteManager.body.myPage.roleLabel, '사이트관리자');
  assert.ok(siteManager.body.adminHub, '사이트 관리자에게는 사이트관리 탭');
  assert.equal(siteManager.body.platformMenu, null, '사이트 관리자에게 전체관리 탭은 없다');

  const church = await access({ subject: 'ekodichurch', grantRole: 'senior_pastor' });
  assert.equal(church.body.myUrl, '/ekodichurch/my/');
  assert.equal(church.body.myPage.roleLabel, '담임목사');
  assert.ok(church.body.adminHub.groups.length > 0);
});

test('헤더 확인(view 없음)은 가볍게: 역할·전체관리 메뉴를 계산하지 않지만 마이페이지 주소는 준다', async () => {
  const plain = await access({ subject: 'gongbang', view: '', platformAdmin: true });
  assert.equal(plain.body.myUrl, '/gongbang/my/');
  assert.equal('myPage' in plain.body, false);
  assert.equal('platformMenu' in plain.body, false);
});

test('모든 사이트 마이페이지에 탭 스크립트를 붙인다(관리자·인증·API·통합 화면 제외), CSP 는 그 파일만 연다', () => {
  for (const ok of ['https://ekodi.kr/ekodichurch/my/', 'https://ekodi.kr/singles/mypage', 'https://ekodi.kr/singles/?view=my', 'https://ekodi.kr/mnubiz/members?view=my']) assert.equal(siteMyPageTabsForUrl(ok), true, ok);
  for (const no of ['https://ekodi.kr/cgconnect/?view=my', 'https://ekodi.kr/gongbang/', 'https://ekodi.kr/admin/?view=my', 'https://ekodi.kr/gongbang/admin?view=my', 'https://ekodi.kr/my/?view=my', 'https://ekodi.kr/auth/?view=my', 'https://evil.example/gongbang/?view=my', 'https://ekodi.kr/?view=my']) assert.equal(siteMyPageTabsForUrl(no), false, no);
  const csp = allowScriptInCsp(allowScriptInCsp("default-src 'none'; script-src https://cdn.example"), '/shell/site-mypage.js');
  assert.match(csp, /https:\/\/ekodi\.kr\/shell\/site-member-menu\.js/);
  assert.match(csp, /https:\/\/ekodi\.kr\/shell\/site-mypage\.js/);
  assert.equal(allowScriptInCsp("script-src 'self'", '/shell/site-mypage.js'), "script-src 'self'");
});

test('탭 화면 스크립트: 화면 표시용·같은 출처·CSP 안전, 탭 순서 [마이페이지·등급][사이트관리][플랫폼관리 ↗ 새 창]', () => {
  const js = read('shell/site-mypage.js');
  assert.doesNotThrow(() => new vm.Script(js));
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|createElement\('style'\)|localStorage\.setItem|eval\(/);
  assert.match(js, /for\(const id of \['my','site','platform'\]\)/);
  assert.match(js, /b\.addEventListener\('click',\(\)=>id==='platform'\?openPlatform\(\):select\(id,true\)\)/, '플랫폼관리는 탭이 아니라 새 창');
  assert.match(js, /window\.open\(platformAuth\('\/admin\/'\),'_blank','noopener'\)/);
  assert.match(js, /T\('플랫폼관리','Platform admin'\)\+' ↗'/);
  assert.doesNotMatch(js, /T\('전체관리'/, '「전체관리」 이름은 쓰지 않는다 (2026-12-19)');
  assert.match(js, /\/workspace-api\/v1\/site-chrome\/access/);
  assert.match(js, /&view=my/);
  assert.match(js, /safeHref=h=>typeof h==='string'&&h\.startsWith\('\/'\)&&!h\.startsWith\('\/\/'\)/);
  assert.match(js, /role','tablist'/);
  assert.match(js, /ArrowLeft','ArrowRight','Home','End'/, '키보드로 탭 이동');
  assert.match(js, /RESERVED=new Set\(\['my','auth','admin','api'/);
  assert.match(js, /n\.style\.setProperty\('display','none','important'\)/, '사이트 CSS display 보다 우선해 숨긴다');
  assert.match(js, /n\.style\.removeProperty\('display'\)/);
  const css = read('shell/site-mypage.css');
  assert.match(css, /@media\(max-width:620px\)/);
  assert.match(css, /\.ekodi-mypage \.ekodi-member-menu__tools\{display:none!important\}/, '탭 안에서는 전용메뉴의 관리 링크를 겹쳐 보이지 않는다');
  const hub = read('shell/site-admin-hub.js');
  assert.match(hub, /const SUBJECT_RE=/);
  assert.doesNotMatch(hub, /const SUBJECTS=new Set\(\['ekodi-church','ekodimission'\]\)/, '교회·선교회 한정 해제');
  assert.match(hub, /&view=my'/);
  assert.match(hub, /ekodi:site-mypage-tab/);
});

test('자체 헤더·별도 워커 사이트(에코디인쇄 등)도 공통 바닥글이 마이페이지 주소에서 탭 스크립트를 붙인다', () => {
  const footer = read('shell/user-ui-footer.js');
  assert.doesNotThrow(() => new vm.Script(footer));
  assert.match(footer, /SITE-MYPAGE-TABS-001/);
  assert.match(footer, /sc\.src='\/shell\/site-mypage\.js'/);
  assert.match(footer, /new URLSearchParams\(location\.search\)\.get\('view'\)==='my'/);
  assert.match(footer, /parts\.includes\('admin'\)/, '관리자 화면에는 붙이지 않는다');
  assert.match(footer, /location\.origin!=='https:\/\/ekodi\.kr'/);
});

test('사이트 이름: 사이트명 표지 → 브랜드 강조 글자 → 제목 중 사이트 부분 → 브랜드 링크 이름, 일반명 EKODI 제외 (운영 확인 2026-12-19)', () => {
  const js = read('shell/site-mypage.js');
  const name = js.slice(js.indexOf('function siteNameFallback(){'), js.indexOf('// 머리글·바닥글은 그대로 두고'));
  assert.match(js, /const GENERIC_NAME=\/\^\(\?:ekodi\|에코디\|홈\|home\)\$\/i;/);
  assert.doesNotMatch(name, /og:site_name/, '모든 사이트가 EKODI 라 쓰지 않는다');
  const order = ['data-ekodi-header-site-name', "querySelector('strong,b')", 'document.title', "getAttribute('aria-label')"].map((k) => name.indexOf(k));
  assert.deepEqual([...order].sort((x, y) => x - y), order, '우선순위');
  assert.ok(order.every((i) => i > 0));
  // 실제 제목으로 고르는 규칙 확인
  const pick = (title) => { const ok = (v) => { const t = String(v || '').replace(/\s+/g, ' ').trim(); return t && t.length <= 20 && !/^(?:ekodi|에코디|홈|home)$/i.test(t) ? t : ''; };
    const parts = title.split(/\s+[|·–—-]\s+/).map(ok).filter(Boolean); return parts.find((t) => /에코디|EKODI\s\S/i.test(t)) || parts[0] || ''; };
  assert.equal(pick('처음 · EKODI 동행'), 'EKODI 동행');
  assert.equal(pick('현수막 시안 · 에코디인쇄'), '에코디인쇄');
  assert.equal(pick('국립목포대학교 경영동문회 · EKODI'), '국립목포대학교 경영동문회');
  assert.equal(pick('에코디공방 · EKODI GONGBANG — 상상을 현실로, 창작을 일상으로'), '에코디공방');
  assert.match(js, /function setHidden\(n,on\)\{n\.hidden=on;if\(on\)n\.style\.setProperty\('display','none','important'\);else n\.style\.removeProperty\('display'\);\}/);
  assert.doesNotMatch(js, /tabButtons\.\w+\.hidden=/, '탭 버튼 숨김은 모두 setHidden 으로');
});

test('모든 사이트 링크 점검(2026-12-19) 보완: 끝에 / 없는 정식 주소, 자체 마이페이지(교회·상인회)도 탭을 붙인다', async () => {
  const { NO_TRAILING_SLASH } = await import('../site-member-menu.js');
  assert.deepEqual([...NO_TRAILING_SLASH].sort(), ['history', 'hub', 'promotion', 'stats', 'trade', 'trend']);
  // SITE-MYPAGE-PERSONAL-001: 이 주소들은 모두 허브·모듈 사이트라 이제 통합 계정 화면으로 간다(목록은 다시 마이페이지를 둘 때를 위해 유지).
  for (const key of NO_TRAILING_SLASH) assert.equal(siteMyPageUrl(key, `/${key}`), `/${key}?view=my`, key);
  assert.equal(siteMyPageUrl('books', '/books'), '/books/?view=my');
  const header = read('shell/unified-user-auth.js');
  assert.ok(header.includes(`[${[...NO_TRAILING_SLASH].map((s) => `'${s}'`).join(',')}].includes(first)`), '헤더도 같은 목록');
  // 같은 불러오기 규칙: 바닥글(모든 공개 페이지), 사이트관리 모듈(교회·선교회 마이페이지), 메뉴 닫기(상인회 등 사이트 셸)
  const rule = (src) => { const start = src.indexOf("if(location.origin!=='https://ekodi.kr'"); const end = src.indexOf('}catch{}})();', start); assert.ok(start > 0 && end > start); return src.slice(start, end).replace(/dataset\.ekodiSiteMypageScript='[^']+'/, ''); };
  const footer = rule(read('shell/user-ui-footer.js'));
  assert.ok(footer.length > 200);
  for (const file of ['shell/site-admin-hub.js', 'shell/site-menu-close.js']) {
    const js = read(file);
    assert.doesNotThrow(() => new vm.Script(js), file);
    assert.equal(rule(js), footer, `${file}: 바닥글과 같은 규칙`);
  }
});

test('실화면 점검 보완(2026-12-19 오후): CSP 와 무관한 스타일, 자체 구분 탭 화면 제외, 계정 이름, 본문 밖 배너', async () => {
  const js = read('shell/site-mypage.js');
  // 스타일 사본이 원본 CSS 파일과 같아야 한다(원본을 고치면 사본도 함께 — node 로 다시 생성).
  const literal = (name) => { const m = js.match(new RegExp(`const ${name}=("(?:[^"\\\\]|\\\\.)*");`)); assert.ok(m, name); return JSON.parse(m[1]); };
  assert.equal(literal('MYPAGE_CSS'), read('shell/site-mypage.css'), 'MYPAGE_CSS 사본 = shell/site-mypage.css');
  assert.equal(literal('HUB_CSS'), read('shell/site-admin-hub.css'), 'HUB_CSS 사본 = shell/site-admin-hub.css');
  assert.match(js, /document\.adoptedStyleSheets=\[\.\.\.document\.adoptedStyleSheets,\.\.\.sheets\]/);
  assert.match(js, /sheet\.replaceSync\(text\)/);
  // 같은 구조의 구분 탭을 가진 화면(상인회)은 겹쳐 그리지 않는다.
  assert.match(js, /const native=document\.querySelector\('\[data-ekodi-site-mypage-native\]'\);/);
  assert.match(read('prototypes/cgma-my.html'), /id="topTabs" role="tablist" aria-label="마이페이지 구분" data-ekodi-site-mypage-native="cgma"/);
  // 이름: 서버 확인 이름 → 세션 → 이메일 앞부분
  assert.match(js, /const name=String\(my\.displayName\|\|meta\.display_name\|\|meta\.full_name\|\|meta\.name\|\|meta\.nickname\|\|String\(u\.email\|\|''\)\.split\('@'\)\[0\]/);
  const projection = siteMyPageProjection({ subjectKey: 'gongbang', platformAdmin: true, displayName: '정찬균' });
  assert.equal(projection.myPage.displayName, '정찬균');
  assert.match(read('site-chrome-runtime.js'), /name:clean\(user\.user_metadata\?\.display_name\|\|user\.user_metadata\?\.full_name/);
  // ?view=my: 본문 밖 첫 화면 배너도 숨긴다(메뉴 nav 는 둔다)
  assert.match(js, /if\(!viewMode\|\|container\.tagName!=='MAIN'\|\|!container\.parentElement\)return inside;/);
  assert.match(js, /n\.tagName!=='NAV'&&!n\.querySelector\('nav'\)/);
});

test('평공목 자기 스타일 파일 허용, Community 휴대폰 머리글 높이 자동(로그아웃·AI 버튼이 본문을 가리지 않게)', () => {
  const headers = read('_headers');
  for (const path of ['/pyeonggongmok/', '/pyeonggongmok/*', '/trade', '/trade/*']) {
    const i = headers.indexOf(`\n${path}\n`);
    assert.ok(i > 0, path);
    const block = headers.slice(i, headers.indexOf('\n\n', i + 2));
    assert.match(block, /! Content-Security-Policy/);
    assert.match(block, /style-src 'self' 'unsafe-inline'/);
    assert.match(block, /frame-ancestors 'none'/);
    assert.match(block, /object-src 'none'/);
  }
  assert.match(read('community/styles.css'), /@media\(max-width:620px\)\{body\{padding-bottom:66px\}\.topbar\{height:auto;min-height:62px;flex-wrap:wrap/);
});
