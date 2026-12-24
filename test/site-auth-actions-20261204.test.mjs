import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleSiteChromeApi } from '../site-chrome-runtime.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const USER = { id: 'u-1', email: 'member@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' };

function fakeDb({ grantRole = null } = {}) {
  return {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...values) { args = values; return stmt; },
        async first() {
          if (/FROM customer_tenants WHERE slug=/.test(sql)) {
            return args[0] === 'ekodi-church' ? { id: 't-church', slug: 'ekodi-church', name: '에코디교회', domain: null, status: 'active' } : null;
          }
          if (/FROM customer_access_grants/.test(sql)) return grantRole ? { role: grantRole, enabled: 1 } : null;
          return null;
        },
        async all() { return { results: [] }; },
        async run() { return {}; },
      };
      return stmt;
    },
  };
}

async function access({ subject = 'ekodichurch', grantRole = null, platformAdmin = false, token = 'tkn', storeAdmin = false, contexts = [] } = {}) {
  const original = globalThis.fetch;
  globalThis.fetch = async url => {
    const href = String(url);
    const reply = body => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    if (href.endsWith('/auth/v1/user')) return reply(USER);
    if (href.includes('/access-api/platform-authority')) return reply({ ok: true, platformAdmin });
    if (href.includes('current_site_activity_contexts')) return reply(contexts);
    if (href.includes('store_user_site_admin_snapshot')) return new Response(storeAdmin ? '{}' : '{"message":"forbidden"}', { status: storeAdmin ? 200 : 403 });
    throw new Error('unexpected ' + href);
  };
  try {
    const headers = token ? { authorization: `Bearer ${token}` } : {};
    const response = await handleSiteChromeApi(new Request(`https://ekodi.kr/v1/site-chrome/access?subject_key=${subject}`, { headers }), { DB: fakeDb({ grantRole }) });
    return { status: response.status, body: await response.json(), cache: response.headers.get('cache-control') };
  } finally { globalThis.fetch = original; }
}

test('일반 회원에게는 관리 메뉴가 보이지 않는다', async () => {
  const result = await access();
  assert.equal(result.status, 200);
  assert.equal(result.body.canManage, false);
  assert.equal(result.body.adminUrl, null);
  assert.equal(result.body.platformAdmin, false);
  assert.equal(result.cache, 'private, no-store');
});

test('그 사이트 관리자에게만 그 사이트 관리 화면이 보인다', async () => {
  const result = await access({ grantRole: 'tenant_admin' });
  assert.equal(result.body.canManage, true);
  assert.equal(result.body.adminUrl, '/ekodichurch/my/?tab=site'); // SITE-ADMIN-HUB-001
  assert.equal(result.body.platformAdmin, false);
});

test('최고관리자는 사이트 권한이 따로 없어도 모든 사이트관리와 전체관리가 보인다', async () => {
  const result = await access({ platformAdmin: true });
  assert.equal(result.body.canManage, true);
  assert.equal(result.body.adminUrl, '/ekodichurch/my/?tab=site'); // SITE-ADMIN-HUB-001
  assert.equal(result.body.platformAdmin, true);
});

test('로그인하지 않은 요청은 권한 확인을 받지 못한다', async () => {
  const result = await access({ token: '' });
  assert.equal(result.status, 401);
});

test('없는 사이트는 관리 화면을 주지 않지만 최고관리자 여부는 알려 준다', async () => {
  const result = await access({ subject: 'nowhere', platformAdmin: true });
  assert.equal(result.body.canManage, false);
  assert.equal(result.body.adminUrl, null);
  assert.equal(result.body.platformAdmin, true);
});

test('서비스 사이트(공방 등)에서도 최고관리자는 사이트관리+전체관리, 그 사이트 관리자는 사이트관리만 (ADMIN-SITE-SCOPED-001)', async () => {
  const sup = await access({ subject: 'gongbang', platformAdmin: true });
  assert.deepEqual([sup.body.canManage, sup.body.adminUrl, sup.body.platformAdmin], [true, '/gongbang/my/?tab=site', true]);
  const member = await access({ subject: 'gongbang' });
  assert.deepEqual([member.body.canManage, member.body.adminUrl, member.body.platformAdmin], [false, null, false]);
  const siteAdmin = await access({ subject: 'insurance', contexts: [{ tenant: 'insurance', authorization_role: 'owner' }] });
  assert.deepEqual([siteAdmin.body.canManage, siteAdmin.body.adminUrl, siteAdmin.body.platformAdmin], [true, '/insurance/?view=my&tab=site', false]);
  const otherSite = await access({ subject: 'insurance', contexts: [{ tenant: 'singles', authorization_role: 'owner' }] });
  assert.equal(otherSite.body.canManage, false, '다른 사이트 권한으로는 보이지 않는다');
  const alias = await access({ subject: 'cheonggyepass', platformAdmin: true });
  assert.equal(alias.body.adminUrl, '/cgpass/?view=my&tab=site');
  // SITE-ADMIN-SERVICE-PAGES-001 (2026-12-25): 서점·교육·투자·페이도 그 사이트 안 관리 화면을 가진다.
  for (const subject of ['invest', 'ekodipay', 'edu', 'books']) {
    const r = await access({ subject, platformAdmin: true });
    const expected = { invest: '/invest/my/?tab=site', ekodipay: '/ekodipay/?view=my&tab=site', edu: '/edu/?view=my&tab=site', books: '/books/?view=my&tab=site' }[subject];
    assert.deepEqual([r.body.canManage, r.body.adminUrl], [true, expected], `${subject}: 최고관리자에게 그 사이트의 사이트관리가 보인다`);
    const member = await access({ subject });
    assert.deepEqual([member.body.canManage, member.body.adminUrl], [false, null], `${subject}: 일반 회원에게는 사이트관리가 보이지 않는다`);
  }
});

test('공통 헤더: 로그인 / 이름(→그 사이트 마이페이지) · 로그아웃 — 사이트관리·전체관리는 마이페이지 탭으로 (SITE-MYPAGE-TABS-001)', () => {
  const source = read('shell/unified-user-auth.js');
  assert.match(source, /link\.textContent=(?:'로그인'|T\('로그인','Log in'\))/);
  assert.match(source, /out\.textContent=T\('로그아웃','Log out'\)/);
  // 모든 항목을 링크로 그려 사이트 헤더 메뉴와 같은 글꼴·크기를 따른다(2026-12-05 실화면 확인 후 보완).
  assert.match(source, /const label=document\.createElement\('a'\);\n    label\.href=myHref/);
  assert.match(source, /const myHref=ownMyUrl\|\|siteMyHref\(access\);/);
  assert.match(source, /if\(!siteSubject\(\)\)return '\/my\/';/, '사이트 밖에서는 통합 마이페이지');
  assert.match(source, /if\(OWN_MY\[first\]\)return OWN_MY\[first\];/, '확인된 자체 마이페이지 우선');
  assert.match(source, /return server\|\|\(\['stats','trend','history','hub','trade','promotion'\]\.includes\(first\)\?'\/'\+first\+'\?view=my':'\/'\+first\+'\/\?view=my'\);/, '자체 마이페이지가 없으면 서버 주소, 없으면 그 사이트 주소 + ?view=my');
  assert.match(source, /const OWN_MY=\{ekodichurch:'\/ekodichurch\/my\/'/);
  const out = source.slice(source.indexOf('function paint()'));
  assert.doesNotMatch(out, /actionLink\(T\('사이트관리','Site admin'\)/, '헤더에 사이트관리 버튼을 두지 않는다');
  assert.match(source, /if\(platformAdmin&&!siteSubject\(\)\)\{const pa=actionLink\(T\('플랫폼관리','Platform admin'\),PLATFORM_ADMIN_ENTRY,'platform-admin'\);pa\.target='_blank';pa\.rel='noopener';parts\.push\(pa\);\}/, '플랫폼관리(옛 전체관리)는 사이트 밖(통합 화면)에서만 헤더에, 새 창으로 (2026-12-19)');
  const createElement = source.indexOf("document.createElement('a')");
  assert.ok(createElement > 0);
  assert.doesNotMatch(source, /createElement\('button'\)/);
  assert.doesNotMatch(source, /'통합관리'|actionLink\('관리'/);
  assert.match(source, /access\.canManage===true&&typeof access\.adminUrl==='string'&&access\.adminUrl\.startsWith\('\/'\)/);
  assert.match(source, /const PLATFORM_ADMIN_ENTRY='\/auth\/\?site=admin&direct=1&return_to='\+encodeURIComponent\('https:\/\/ekodi\.kr\/admin\/'\)/);
  assert.match(source, /\['로그아웃','Log out','Sign out'\]\.includes\(String\(item\.textContent\|\|''\)\.trim\(\)\)/, '페이지 자체 로그아웃(한/영)이 있으면 중복 생략');
  assert.match(source, /workspace-api\/v1\/site-chrome\/access/);
  // 로그아웃은 중앙 세션과 이 탭의 사이트 세션을 함께 지운다(저장은 하지 않음).
  assert.match(source, /auth\/v1\/logout\?scope=local/);
  assert.match(source, /if\(TOKEN_KEY\.test\(key\)\)localStorage\.removeItem\(key\)/);
  assert.doesNotMatch(source, /localStorage\.setItem|sessionStorage\.setItem|innerHTML/);
  const css = read('shell/user-ui-shell.css');
  assert.match(css, /EKODI-UNIFIED-AUTH-ACTIONS-001/);
  assert.match(css, /\.ekodi-unified-auth__logout\[aria-disabled=true\]/);
});

test('이미 로그인되어 있으면 로그인 화면에서 묻지 않고 바로 진행한다', () => {
  const client = read('auth-site/client-auth.js');
  assert.match(client, /if\(!PREOPENED_BRIDGE&&SWITCH_ACCOUNT_REQUESTED\)\{askContinueOrSwitch\(existing\);return\}\n    await continueExistingSession\(existing\);/);
  const admin = read('auth-site/admin-auth.js');
  assert.match(admin, /관리자 화면으로 바로 이동합니다/);
  assert.match(admin, /return continueWithCentralGoogle\(\);/);
  assert.doesNotMatch(admin, /이 계정으로 계속/);
});

test('shared header account menu and AI chip follow <html lang> (owner request 2026-12-12)', async () => {
  const { readFile } = await import('node:fs/promises');
  const auth = await readFile(new URL('../shell/unified-user-auth.js', import.meta.url), 'utf8');
  const ai = await readFile(new URL('../shell/personal-ai-switch.js', import.meta.url), 'utf8');
  for (const src of [auth, ai]) {
    assert.match(src, /function isEn\(\)\{return \/\^en\(\?:-\|\$\)\/i\.test\(document\.documentElement\.getAttribute\('lang'\)\|\|''\)\}/);
    assert.match(src, /new MutationObserver\(\w+\)\.observe\(document\.documentElement,\{attributes:true,attributeFilter:\['lang'\]\}\)/);
  }
  assert.match(auth, /\+':'\+\(isEn\(\)\?'en':'ko'\);/, 'identity key includes language so the menu repaints');
  for (const en of ["'Log in'", "'Log out'", "'Platform admin'"]) assert.ok(auth.includes(en), en);
  // 사이트관리는 마이페이지 구분 탭(SITE-MYPAGE-TABS-001)에서 같은 언어 규칙을 따른다.
  const tabs = await readFile(new URL('../shell/site-mypage.js', import.meta.url), 'utf8');
  for (const en of ["'Site admin'", "'Platform admin'", "'My page'"]) assert.ok(tabs.includes(en), en);
  for (const en of ["'AI auto'", "'Choose my AI'", "'In use'", "'Close'"]) assert.ok(ai.includes(en), en);
});

test('BBQ 무안청계점: 최고관리자는 사이트관리와 전체관리, 매장 관리자는 사이트관리만, 일반 회원은 둘 다 없음', async () => {
  const admin = await access({ subject: 'bbqcg', platformAdmin: true });
  assert.deepEqual([admin.body.canManage, admin.body.adminUrl, admin.body.platformAdmin], [true, '/bbqcg/?view=my&tab=site', true]);
  const owner = await access({ subject: 'bbqcg', storeAdmin: true });
  assert.deepEqual([owner.body.canManage, owner.body.adminUrl, owner.body.platformAdmin], [true, '/bbqcg/?view=my&tab=site', false]);
  const member = await access({ subject: 'bbqcg' });
  assert.deepEqual([member.body.canManage, member.body.adminUrl, member.body.platformAdmin], [false, null, false]);
});

test('구로·인쇄·청계잇다: 사이트관리는 각 사이트 자체 관리로 (ADMIN-SITE-SCOPED-001, 2026-12-12)', async () => {
  for (const [subject, url] of [['guro', '/guro/?view=my&tab=site'], ['print', '/print/?view=my&tab=site'], ['cheonggye-local', '/cheonggye/?view=my&tab=site']]) {
    const sup = await access({ subject, platformAdmin: true });
    assert.deepEqual([sup.body.canManage, sup.body.adminUrl], [true, url], subject);
  }
  const guroAdmin = await access({ subject: 'guro', contexts: [{ tenant: 'guro', authorization_role: 'tenant_admin' }] });
  assert.deepEqual([guroAdmin.body.canManage, guroAdmin.body.adminUrl, guroAdmin.body.platformAdmin], [true, '/guro/?view=my&tab=site', false]);
  const auth = read('shell/unified-user-auth.js');
  assert.match(auth, /cheonggye:'cheonggye-local'/, '청계잇다(/cheonggye)는 상인회(cgma)가 아닌 자체 관리로');
  const { routeGuroApex } = await import('../guro-petition-apex-gateway.js');
  const r = await routeGuroApex(new Request('https://ekodi.kr/guro/admin'), {});
  assert.equal(r.status, 307); assert.equal(r.headers.get('location'), '/guro/manage');
  assert.match(read('print-studio/admin/index.html'), /url=\/print\/#adminPrintOrder/);
  const sql = read('supabase/migrations/20261212233000_site_admin_registry_service_sites.sql');
  assert.match(sql, /where t\.slug in \('guro', 'mnubiz'\)\s+and coalesce\(t\.settings->>'operating_model', ''\) = ''/);
  assert.match(sql, /from public\.volunteer_site_admin_grants g/);
});
