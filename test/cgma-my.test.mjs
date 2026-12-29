import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isCgmaMyPath, routeCgmaMy, cgmaAdminHandoff, CGMA_DEDICATED_ADMIN_KEYS } from '../cgma-my-route.js';
import { siteMemberMenu, siteMyPath } from '../site-member-menu.js';
import { workspaceAdminPage, workspaceAdminCss } from '../workspace-admin-page.js';
import worker from '../platform-router-entry-worker.js';

test('CGMA work menus live in the CGMA My page (2026-12-13)', () => {
  assert.equal(siteMyPath('cgma'), '/cgma/my/');
  const keys = siteMemberMenu('cgma', { platformAdmin:true }).groups.flatMap(g => g.items.map(i => i.key));
  for (const k of ['checkin', 'accounting', 'member', 'stores', 'edocs', 'education-survey']) assert.ok(keys.includes(k), k);
  assert.deepEqual(siteMemberMenu('cgma', { role:'viewer' }).groups, [], 'viewer has no work menu');
  assert.ok(CGMA_DEDICATED_ADMIN_KEYS.includes('accounting'));
  assert.ok(!CGMA_DEDICATED_ADMIN_KEYS.includes('services'), 'common menu stays in admin');
});

test('old admin addresses hand off to My page tabs; embed=my frames only the body', () => {
  const moved = cgmaAdminHandoff(new URL('https://ekodi.kr/cgma/admin/accounting'));
  assert.equal(moved.response.status, 308);
  assert.equal(moved.response.headers.get('location'), '/cgma/my/?tab=accounting');
  assert.equal(moved.response.headers.get('x-ekodi-route'), 'workspace-admin', 'CGMA gateway only passes workspace-admin responses');
  assert.equal(cgmaAdminHandoff(new URL('https://ekodi.kr/cgma/admin/services')), null);
  assert.equal(cgmaAdminHandoff(new URL('https://ekodi.kr/cgma/admin')), null);
  assert.deepEqual(cgmaAdminHandoff(new URL('https://ekodi.kr/cgma/admin/member?embed=my')), { embed:true, key:'member' });
  const framed = workspaceAdminPage('/cgma/admin/member', { embed:true });
  assert.match(framed.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.equal(framed.headers.get('x-frame-options'), 'SAMEORIGIN');
  const normal = workspaceAdminPage('/cgma/admin/member');
  assert.match(normal.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('embed CSS hides admin chrome only in embed mode', async () => {
  const css = await workspaceAdminCss().text();
  assert.match(css, /html\[data-ekodi-admin-embed="my"\] \[data-ekodi-admin-topbar\]/);
  const html = await workspaceAdminPage('/cgma/admin/member', { embed:true }).text();
  assert.match(html, /<html lang="ko" data-ekodi-admin-embed="my"/);
  assert.doesNotMatch(await workspaceAdminPage('/cgma/admin/member').text(), /data-ekodi-admin-embed/);
});

test('router: /cgma/admin/<work> redirects, embed serves body-only admin, /cgma/my/ is its own page', async () => {
  const files = { '/cgma/my/':['prototypes/cgma-my.html', 'text/html; charset=utf-8'], '/cgma/my/app.js':['prototypes/cgma-my.js', 'text/javascript'] };
  const env = { ASSETS:{ fetch:async r => { const f = files[new URL(r.url).pathname]; return f ? new Response(await readFile(new URL('../' + f[0], import.meta.url)), { headers:{ 'content-type':f[1] } }) : new Response('nf', { status:404 }); } }, ENVIRONMENT:'test' };
  const ctx = { waitUntil(){}, passThroughOnException(){} };
  let r = await worker.fetch(new Request('https://ekodi.kr/cgma/admin/member'), env, ctx);
  assert.equal(r.status, 308); assert.equal(r.headers.get('location'), '/cgma/my/?tab=member');
  r = await worker.fetch(new Request('https://ekodi.kr/cgma/admin/member?embed=my'), env, ctx);
  assert.equal(r.status, 200); assert.match(await r.text(), /data-ekodi-admin-embed="my"/);
  r = await worker.fetch(new Request('https://ekodi.kr/cgma/my/?tab=member'), env, ctx);
  assert.equal(r.status, 200); assert.equal(r.headers.get('x-ekodi-route'), 'cgma-my');
  assert.match(r.headers.get('content-security-policy'), /frame-src 'self'/);
  assert.equal(r.headers.get('x-ekodi-site-member-menu'), 'v1', 'own tabs; no duplicate injected member menu');
  assert.match(await r.text(), /상인회 메뉴/);
  assert.equal(isCgmaMyPath('/cgma/mypage'), false);
  r = await routeCgmaMy(new Request('https://ekodi.kr/cgma/my/x.json'), env);
  assert.equal(r.status, 404);
});

test('My page uses the CGMA user chrome and shows newsletter menus by permission (2026-12-13)', async () => {
  const html = await readFile(new URL('../prototypes/cgma-my.html', import.meta.url), 'utf8');
  assert.match(html, /<body class="cgma-user-page">/);
  // MYPAGE-HEADER-SIMPLE-001 (2026-12-19): 사용자 화면(/cgma/)과 같은 머리 — cgma-shared-header·더보기 메뉴·같은 머리 스타일 파일.
  assert.match(html, /<header class="header cgma-shared-header" data-ekodi-fixed-header="v1">[\s\S]*cgma-header-tabs[\s\S]*id="cgmaMoreToggle"[\s\S]*id="cgmaMoreMenu"/);
  assert.match(html, /href="\/cgma\/cgma-compact-ui\.css\?v=20261224-header"/);
  assert.doesNotMatch(html, /CHEONGGYE MERCHANTS/);
  assert.match(html, /<footer data-ekodi-footer><\/footer>/);
  assert.match(html, /src="\/cgma\/site-shell\.js/);
  const js = await readFile(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
  // 2026-12-23: 「내 소식지 설정」(/sosik/cgma/my)과 「소식지 보기」는 마이페이지 「소식지」 한 화면(받기 설정 + 목록, /api/sosik/my)으로.
  assert.match(js, /fetch\('\/api\/sosik\/my\?site=cgma'/); assert.match(js, /\/sosik\/cgma\/admin/);
  assert.match(js, /if\(data\?\.canManage\)found\.push\(SITE_SETTINGS,NEWSLETTER\.manage,SITE_MEMBERS\)/, '서비스 설정·소식지 관리·권한은 사이트 관리자에게만');
  assert.match(js, /label:'소식지 관리',href:'\/sosik\/cgma\/admin'/, '명칭 「소식지 관리」');
  assert.match(js, /ekodi_token/, 'returns from central login like the CGMA user pages');
  const { newsletterSiteMy } = await import('../ekodi-newsletter-module.js').then(m => ({ newsletterSiteMy: m.renderSiteMy }));
  const site = Object.values((await import('../ekodi-newsletter-module.js')).NEWSLETTER_SITES).find(s => s.slug === 'cgma');
  assert.match(newsletterSiteMy(site), /html\.in-frame body>header\.top/, 'newsletter hides its own chrome inside the My page frame');
});

test('2026-12-19 마이페이지 통일: [마이페이지] 첫 화면은 상인회 고유 마이페이지, [사이트관리] 관리자 메뉴, [플랫폼관리 ↗] 새 창', async () => {
  const html = await readFile(new URL('../prototypes/cgma-my.html', import.meta.url), 'utf8');
  const js = await readFile(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
  assert.match(html, /id="topTabs" role="tablist" aria-label="마이페이지 구분"/);
  // CGMA-HEADER-UNIFY-001 (2026-12-24 회장 지시): 사이트명은 항상, 오른쪽은 「로그인」 또는 「사용자명」·「로그아웃」만 — 상인회 공통 파일이 그린다.
  const head = html.match(/<header class="header cgma-shared-header"[\s\S]*?<\/header>/)[0];
  assert.match(head, /<b>청계면상인회<\/b>/);
  assert.match(head, /<div class="cgma-header-tools"><a class="nav-cta cgma-login-link" href="\/auth\/\?site=cgma&amp;direct=1">로그인<\/a><\/div>/);
  assert.doesNotMatch(html + js, /Google 로그인|myUserLink|authBtn/);
  assert.match(html, /href="\/cgma\/cgma-header\.css\?v=/); assert.match(html, /src="\/cgma\/cgma-mypage-nav\.js\?v=/);
  assert.match(js, /const s=session\(\)\|\|await refreshSession\(\);\n  if\(!s\)\{signedOut\(\);return\}\n  syncHeader\(\);/, '만료 토큰은 갱신해 머리·본문 상태를 맞춘다');
  assert.doesNotMatch(html + js, /myLink\('내 가게'|'전체관리'|myLinks/, '예전 「내 가게」「전체관리」 버튼 없음');
  // 2026-12-23 회장 지시: 첫 화면은 「회원 공지」, 이어 회의록·수입·지출 총괄표. 「내 가게」는 맨 위 구분(마이페이지와 사이트관리 사이)으로.
  // 2026-12-23(02:03) 회장 지시: 첫 화면(기본)은 「회원상태」, 이어 회원공지 · 정관 · 예산안 · 회의록 · 소식지 · 자료실.
  assert.match(js, /items:Object\.freeze\(\[\{key:'my-member',label:'회원상태',localPanel:'member-status',always:true\},\{key:'my-guide',label:'회원공지',localPanel:'guide'\},\{key:'my-bylaws',label:'정관',localBylaws:true\}/, '첫 화면 = 회원상태');
  assert.match(js, /tab\('my','마이페이지'\);\n  tab\('pass','청계패스'\);\n  tab\('store','내 가게AI'\);\n  if\(sections\.site\.length\)tab\('site','사이트관리'\)/);
  assert.doesNotMatch(js, /회원·내 가게/);
  assert.match(js, /tab\('my','마이페이지'\);/, '2026-12-19: 마이페이지 버튼에 등급 문구 없음');
  assert.match(html, /\.my-top-link\{background:#f4f7f5\}/, '2026-12-19: 플랫폼관리는 왼쪽(다른 버튼 옆)');
  assert.doesNotMatch(html, /\.my-top-link\{margin-left:auto/);
  assert.match(js, /if\(sections\.site\.length\)tab\('site','사이트관리'\)/);
  assert.match(js, /a\.textContent='플랫폼관리 ↗';a\.href=platformAdminUrl\(menu\.platformAdminHref\);a\.target='_blank';a\.rel='noopener'/);
  assert.match(js, /PLATFORM_ORIGIN='https:\/\/ekodi\.kr'/, 'cgma.or.kr 에서도 플랫폼 관리자(ekodi.kr/admin)로 — /admin 은 cgma.or.kr 에서 사이트 관리자다');
  assert.ok(js.indexOf("label:'회원상태'") < js.indexOf("label:'소식지'"));
  assert.doesNotMatch(js, /label:'내 소식지 설정'|label:'소식지 보기'|label:'수입·지출 총괄표'/, '소식지 두 메뉴·총괄표는 합쳤다');
  assert.match(js, /if\(location\.hostname==='cgma\.or\.kr'&&u\.pathname\.startsWith\('\/cgma\/member\/'\)\)u\.pathname=u\.pathname\.slice\(5\)/, 'cgma.or.kr 에서는 /member/ 직접');
});

test('2026-12-19 서비스설정: 마이페이지 프레임(embed=my)에서는 본문만, 프레임 밖 /cgma/admin/services 는 기존 관리자 화면 그대로', async () => {
  const { cgmaAdminHandoff, CGMA_EMBED_COMMON_KEYS, CGMA_DEDICATED_ADMIN_KEYS } = await import('../cgma-my-route.js');
  for (const key of ['services', 'members', 'publishing', 'documents', 'finance', 'mail']) assert.ok(CGMA_EMBED_COMMON_KEYS.includes(key), key + ' 는 프레임에서 본문만');
  assert.ok(!CGMA_EMBED_COMMON_KEYS.includes('overview'), '운영 홈은 넣지 않음');
  assert.deepEqual(cgmaAdminHandoff(new URL('https://ekodi.kr/cgma/admin/services?embed=my')), { embed:true, key:'services' });
  assert.equal(cgmaAdminHandoff(new URL('https://ekodi.kr/cgma/admin/services')), null, '프레임 밖에서는 마이페이지로 보내지 않는다');
  for (const key of ['market-oversight', 'petitions']) assert.ok(!CGMA_DEDICATED_ADMIN_KEYS.includes(key), `${key} 메뉴 삭제`);
});

// 2026-12-19 회장 요청: 마이페이지 틀이 끝없이 길어져 바닥이 안 보이던 문제 — 화면 고정층(워터마크)·100vh 바탕은 재지 않는다. 본문은 머리와 같은 1180px 가운데.
test('2026-12-19 my page frame does not grow forever and content is centered', async () => {
  const js = await readFile(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../prototypes/cgma-my.html', import.meta.url), 'utf8');
  assert.match(js, /if\(cs\.position==='fixed'\)continue;/);
  assert.match(js, /html,body\{min-height:0!important;height:auto!important\}/);
  assert.match(html, /body\.cgma-user-page>main#main\.my-wrap\{width:min\(1180px,calc\(100% - 16px\)\)!important;margin:10px auto 28px!important/);
});

test('2026-12-23 회장 지시: 「내 가게AI」 탭 — 같은 말을 되풀이하는 세부 탭·제목 없음', async () => {
  const js = await readFile(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
  assert.match(js, /label:'내 가게AI'/);
  assert.doesNotMatch(js, /'내 가게 · 가게 AI 서비스'/);
  // 세부 메뉴가 하나뿐인 구분(내 가게AI)은 세부 탭 줄을 그리지 않는다.
  assert.match(js, /if\(sections\[section\]\.reduce\(\(n,g\)=>n\+g\.items\.length,0\)<2\)return;/);
});

test('2026-12-23 회장 요청: 마이페이지 틀 안쪽 스크롤 없음 — 아래 여백까지 재고, 다 들어간 때만 스크롤을 끈다', async () => {
  const js = await readFile(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
  assert.match(js, /r\.bottom\+win\.scrollY\+Math\.max\(0,parseFloat\(cs\.marginBottom\)\|\|0\)/);
  assert.match(js, /@media screen\{html\.ekodi-my-fitted,html\.ekodi-my-fitted body\{overflow-y:hidden!important\}\}/);
  // 넘치는 내용이 있으면 스크롤을 남겨 잘리지 않게 한다.
  assert.match(js, /classList\.toggle\('ekodi-my-fitted',Math\.max\(root\.scrollHeight,doc\.body\.scrollHeight\)<=frame\.clientHeight\+4\)/);
});
