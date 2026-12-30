// SITE-MYPAGE-PERSONAL-001 (2026-12-19 소유자 지시)
// 1) 마이페이지는 회원·운영진이 있는 단위 사이트에만 — 허브·통합·모듈·전문기능 사이트는 사이트 마이페이지가 없다.
// 2) 마이페이지 첫 화면은 링크 모음이 아니라 실제 내용(내 정보·참여현황 각각 한 줄 — SITE-MYPAGE-LINES-001).
// 3) 「사이트관리」는 그 사이트의 실제 관리 메뉴 이름을 탭으로 보이고 바로 아래(같은 출처 프레임)에 화면을 연다.
// 4) 휴대폰에서도 [마이페이지·등급] [사이트관리] [플랫폼관리 ↗] 가 한 줄.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  SITE_MYPAGE_EXCLUDED, siteHasMyPage, siteMyPageUrl, siteAdminHubMenuForSite, siteParticipation, WORKSPACE_ADMIN_MY_GROUPS,
} from '../site-member-menu.js';
import { siteMyPageTabsForUrl } from '../site-member-menu-guarantee.js';
import { siteMyPageProjection } from '../site-chrome-runtime.js';
import { CHECKIN_SITES, CHECKIN_SUBJECT_SITE } from '../checkin-route.js';
import { SITE_ADMIN_FRAME_ROOT } from '../platform-security-policy.js';
import { TENANT_ADMIN_CAPABILITIES } from '../tenant-admin-policy.js';
import { ORGANIZATION_ADMIN_TENANTS, ORGANIZATION_ADMIN_MENU, organizationAdminPage, isOrganizationAdminPath } from '../organization-admin-page.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const copyOf = (src, name) => {
  const m = src.match(new RegExp(`const ${name}=new Set\\((\\[[^\\]]*\\])\\);`));
  assert.ok(m, name);
  return JSON.parse(m[1].replace(/'/g, '"'));
};

test('마이페이지 대상: 모든 사이트(새 사이트 기본 있음), 사이트가 아닌 주소만 없음', () => {
  for (const unit of ['ekodi-church', 'ekodichurch', 'ekodimission', 'cgma', 'cgmurrc', 'mnubiz', 'jubilee', 'open', 'guro', 'seonammedi',
    'mokpo-presbytery', 'pyeonggongmok', 'raonsiuteo', 'singles', 'bbqcg', 'cafe', 'jadam', 'pizzamaru', 'yogurt', 'ekodi-biz', 'ekodibiz', 'brand-new-tenant']) {
    assert.equal(siteHasMyPage(unit), true, unit);
  }
  // SITE-MYPAGE-EVERY-SITE-001 (2026-12-25): 허브·통합·모듈·전문기능 사이트도 모두 있다.
  for (const every of ['hub', 'homepage', 'promotion', 'cmpmyi', 'business-coop', 'community', 'local-commerce', 'delivery', 'notifications', 'sosik',
    'ai', 'modu-ai', 'bible', 'books', 'publishing', 'journal', 'author', 'edu', 'education', 'learn', 'research', 'life', 'work', 'office', 'energy',
    'insurance', 'invest', 'money', 'ekodipay', 'trade', 'business', 'management', 'support', 'messenger', 'mail', 'live', 'video', 'cloud', 'social',
    'stats', 'trend', 'admission', 'history', 'policy', 'pillars', 'constitution', 'cabinet', 'proposal', 'print', 'mall', 'ekodimall', 'funding', 'experience', 'travel',
    'volunteer', 'developer', 'qtin', 'gongbang']) assert.equal(siteHasMyPage(every), true, every);
  // 남은 제외는 사이트가 아닌 주소(통합 계정 화면·별칭·비공개)뿐.
  assert.deepEqual(Object.keys(SITE_MYPAGE_EXCLUDED).sort(), ['cgconnect', 'cheonggye', 'ekodibooks', 'marketing', 'media', 'meet', 'my', 'org', 'pay', 'shop', 'space', 'stores']);
  for (const no of [...Object.keys(SITE_MYPAGE_EXCLUDED), 'cheonggye-local', '']) assert.equal(siteHasMyPage(no), false, no);
});

test('로그인 이름이 가는 곳: 그 사이트 마이페이지, 자체 화면이 있으면 그 화면, 사이트가 아닌 주소는 통합 계정 화면(/my/)', () => {
  assert.equal(siteMyPageUrl('hub', '/hub'), '/hub?view=my');
  assert.equal(siteMyPageUrl('cheonggye-local', '/cgconnect'), '/my/');
  assert.equal(siteMyPageUrl('trade', '/trade'), '/trade?view=my');
  assert.equal(siteMyPageUrl('invest', '/invest'), '/invest/my/', '에코디투자 자체 화면');
  assert.equal(siteMyPageUrl('mnubiz', '/mnubiz'), '/mnubiz/?view=my');
  assert.equal(siteMyPageUrl('guro', '/guro'), '/guro/?view=my');
  for (const no of ['https://ekodi.kr/cgconnect/?view=my', 'https://ekodi.kr/pay/?view=my', 'https://ekodi.kr/my/?view=my']) assert.equal(siteMyPageTabsForUrl(no), false, no);
  for (const ok of ['https://ekodi.kr/hub?view=my', 'https://ekodi.kr/print/?view=my', 'https://ekodi.kr/invest/my/', 'https://ekodi.kr/bible/?view=my', 'https://ekodi.kr/guro/?view=my', 'https://ekodi.kr/mokpo-presbytery/?view=my', 'https://ekodi.kr/singles/my/']) assert.equal(siteMyPageTabsForUrl(ok), true, ok);
});

test('화면 사본(탭 스크립트·공통 머리글)은 서버 목록과 같다', () => {
  const server = Object.keys(SITE_MYPAGE_EXCLUDED).sort();
  const mypage = read('shell/site-mypage.js');
  const header = read('shell/unified-user-auth.js');
  assert.deepEqual(copyOf(mypage, 'NO_MYPAGE').sort(), server, 'shell/site-mypage.js');
  assert.deepEqual(copyOf(header, 'NO_MYPAGE').sort(), server, 'shell/unified-user-auth.js');
  const entry = read('shell/site-mypage-entry.js');
  assert.deepEqual(copyOf(entry, 'NO_MYPAGE').sort(), server, 'shell/site-mypage-entry.js');
  assert.equal(entry.match(/const OWN_MY=\{[^}]*\};/)[0], header.match(/const OWN_MY=\{[^}]*\};/)[0], '자체 마이페이지 주소도 같다');
  for (const file of ['shell/user-ui-footer.js', 'shell/site-menu-close.js']) assert.match(read(file), /src='\/shell\/site-mypage-entry\.js'/, file);
  assert.match(mypage, /if\(!ownPage&&!viewMode\)return;\nif\(NO_MYPAGE\.has\(first\)&&!\(params\.get\('tab'\)==='site'/);
  assert.match(header, /if\(OWN_MY\[first\]\)return OWN_MY\[first\];\n  if\(NO_MYPAGE\.has\(first\)\)return '\/my\/';/);
  assert.match(header, /function ensureSiteMypage\(\)\{\n  const parts=location\.pathname\.split\('\/'\)\.filter\(Boolean\);\n  if\(NO_MYPAGE\.has\(String\(parts\[0\]\|\|''\)\.toLowerCase\(\)\)&&new URLSearchParams\(location\.search\)\.get\('tab'\)!=='site'\)return;/);
});

test('사이트관리 메뉴별 탭: 공통 사이트 관리자 화면의 메뉴·필요 권한과 같고, 각 화면은 같은 출처 프레임(?embed=my)', () => {
  // workspace-admin-page.js 의 일반 사이트 SECTION_CAPABILITY(몰 제외)와 같은 권한
  const src = read('workspace-admin-page.js');
  const block = src.match(/:\{services:POLICY\.capabilities\.site,chrome:POLICY\.capabilities\.site,[^}]*\}/);
  assert.ok(block, 'SECTION_CAPABILITY');
  const map = Object.fromEntries([...block[0].matchAll(/'?([a-z-]+)'?:POLICY\.capabilities\.([A-Za-z]+)/g)].map((m) => [m[1], m[2]]));
  const keys = WORKSPACE_ADMIN_MY_GROUPS.flatMap((g) => g.items);
  assert.ok(keys.length >= 12);
  for (const item of keys) {
    assert.equal(map[item.key], item.capability, `${item.key}: 관리자 화면과 같은 권한`);
    assert.ok(TENANT_ADMIN_CAPABILITIES[item.capability], item.capability);
  }

  const full = siteAdminHubMenuForSite('raonsiuteo', { role: 'tenant_admin', canManage: true, adminRoot: '/raonsiuteo/admin', workspaceAdmin: true, label: '라온시우터' });
  assert.deepEqual(full.groups.map((g) => g.label), ['운영', '소통 · 홍보', '재무 · 문서', '사이트 설정']);
  assert.ok(!full.groups.some((g) => g.items.some((i) => i.label === '관리자 화면')), '관리자 화면 하나가 아니라 메뉴별 탭');
  const router = read('platform-router-entry-worker.js');
  const embed = router.match(/url\.searchParams\.get\('embed'\)==='my'&&(\/\^\\\/\(\?!cgma\\\/\)[^ ]*?\/i)\.test\(url\.pathname\)&&isWorkspaceAdminPath\(url\.pathname\)\)return workspaceAdminPage\(url\.pathname,\{embed:true\}\);/);
  assert.ok(embed, '모든 사이트 관리 메뉴가 embed=my 로 본문만 열린다(상인회는 자체 인계)');
  const embedRe = vm.runInNewContext(embed[1]);
  for (const item of full.groups.flatMap((g) => g.items)) {
    const url = new URL(item.href, 'https://ekodi.kr');
    assert.equal(url.searchParams.get('embed'), 'my', item.href);
    assert.ok(SITE_ADMIN_FRAME_ROOT.test(url.pathname), `${item.href}: 같은 출처 프레임 허용`);
    assert.ok(embedRe.test(url.pathname), `${item.href}: 라우터 embed 규칙`);
    assert.equal(item.top, false);
  }
  assert.equal(embedRe.test('/cgma/admin/member'), false, '상인회는 자체 인계(cgmaAdminHandoff)');
  // 정식 주소를 거쳐 기존 라우터(site-worker.js)로 가는 사이트(목포노회 등)도 같은 규칙으로 본문만 연다(2026-12-19 운영 확인 보완).
  const legacy = read('site-worker.js').match(/url\.searchParams\.get\('embed'\) === 'my' && (\/\^\\\/\(\?!cgma\\\/\)[^ ]*?\/i)\.test\(url\.pathname\) && isWorkspaceAdminPath\(url\.pathname\)\) return workspaceAdminPage\(url\.pathname, \{ embed: true \}\);/);
  assert.ok(legacy, 'site-worker.js embed=my rule');
  assert.equal(legacy[1], embed[1], '두 라우터가 같은 주소 규칙');

  // 권한별: 회계 담당은 운영 홈·지급 수령·재무만
  const accountant = siteAdminHubMenuForSite('raonsiuteo', { role: 'accountant', canManage: true, adminRoot: '/raonsiuteo/admin', workspaceAdmin: true });
  assert.deepEqual(accountant.groups.flatMap((g) => g.items.map((i) => i.key)), ['overview', 'confirmations', 'finance']);
  // 공통 관리자 화면이 아닌 사이트(서비스 사이트·매장)·두 단계 주소는 그 사이트 관리자 화면 하나
  assert.deepEqual(siteAdminHubMenuForSite('guro', { platformAdmin: true, adminRoot: '/guro/admin' }).groups.map((g) => g.id), ['site-admin']);
  assert.deepEqual(siteAdminHubMenuForSite('jubilee', { platformAdmin: true, adminRoot: '/business-coop/jubilee/admin', workspaceAdmin: true }).groups.map((g) => g.id), ['site-admin', 'participation', 'newsletter']);
  // 비즈: 전용메뉴(재무 포함)가 겹치지 않는다
  const biz = siteAdminHubMenuForSite('ekodi-biz', { platformAdmin: true, adminRoot: '/ekodibiz/admin', workspaceAdmin: true });
  const bizKeys = biz.groups.flatMap((g) => g.items.map((i) => i.key));
  assert.equal(new Set(bizKeys).size, bizKeys.length, '같은 메뉴가 두 번 보이지 않는다');
  assert.ok(biz.groups.find((g) => g.id === 'biz').items.every((i) => i.href.endsWith('?embed=my')));
  // 기본 거부
  assert.equal(siteAdminHubMenuForSite('raonsiuteo', { adminRoot: '/raonsiuteo/admin', workspaceAdmin: true }), null);
});

test('참여 모듈 사이트: 마이페이지 첫 화면 내 참여 기록, 사이트관리에 참여관리(QR·승인) 탭', () => {
  for (const [subject, key] of Object.entries(CHECKIN_SUBJECT_SITE)) {
    assert.deepEqual(siteParticipation(subject), { site: key, tenant: CHECKIN_SITES[key].tenant, name: CHECKIN_SITES[key].name }, subject);
  }
  assert.equal(siteParticipation('guro'), null);
  const mnubiz = siteAdminHubMenuForSite('mnubiz', { role: 'tenant_admin', canManage: true, adminRoot: '/mnubiz/admin', workspaceAdmin: true });
  const checkin = mnubiz.groups.find((g) => g.id === 'participation');
  assert.deepEqual(checkin.items, [{ key: 'checkin', label: '참여관리 · QR출석', href: '/checkin/manage?site=mnubiz&embed=1', top: false }]);
  assert.match(read('checkin-route.js'), /const MANAGE_CSP=CSP\.replace\("frame-ancestors 'none'","frame-ancestors 'self'"\);/, '참여관리 화면은 같은 출처 프레임 허용');
  assert.equal(siteAdminHubMenuForSite('mnubiz', { role: 'marketer', canManage: true, adminRoot: '/mnubiz/admin', workspaceAdmin: true }).groups.some((g) => g.id === 'participation'), false, '출석 권한 없는 역할에는 없음');

  const p = siteMyPageProjection({ subjectKey: 'mnubiz', role: 'member', adminRoot: '/mnubiz/admin', workspaceAdmin: true });
  assert.equal(p.myPage.enabled, true);
  assert.equal(p.myPage.canManage, false);
  assert.deepEqual(p.myPage.participation, { site: 'mnubiz', tenant: 'mnubiz', name: '경영동문회' });
  assert.equal(p.adminHub, null, '일반 회원은 사이트관리 탭 없음');
  assert.equal(siteMyPageProjection({ subjectKey: 'hub', platformAdmin: true }).myPage.enabled, true);
  const runtime = read('site-chrome-runtime.js');
  assert.equal((runtime.match(/workspaceAdmin:true/g) || []).length, 1, '공통 사이트 관리자 화면은 활성 테넌트에서만');
  assert.match(runtime, /adminRoot:`\$\{canonicalPath\(tenant\.slug\)\}\/admin`,myUrl,displayName:who\.name,workspaceAdmin:true/);
});

test('첫 화면 스크립트: 링크 대신 실제 내용, 휴대폰 한 줄 탭', () => {
  const js = read('shell/site-mypage.js');
  assert.doesNotThrow(() => new vm.Script(js));
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|eval\(/);
  assert.doesNotMatch(js, /MEMBER_MENU_SUBJECTS|loadScript\('\/shell\/site-member-menu\.js'/, '링크 카드(전용메뉴·참여 링크)를 첫 화면에 붙이지 않는다');
  assert.doesNotMatch(js, /T\('사이트 홈으로'/);
  assert.match(js, /fetch\('\/checkin\/api\?tenant='\+encodeURIComponent\(tenant\)\+query/);
  assert.match(js, /presence\(part\.tenant,'&mine=1',token\)/);
  assert.match(js, /T\('참여현황','Participation'\)/);
  assert.match(js, /T\('가입 ','Joined '\)\+joined/);
  assert.match(js, /T\('로그인 ','sign-in '\)\+recent/);
  assert.match(js, /timeZone:'Asia\/Seoul'/);
  assert.match(read('shell/site-admin-hub.js'), /host\.__ekodiHubOpenKey=key=>\{const hit=all\.find\(i=>i\.key===key\);if\(hit\)open\(hit\);\};/);
  const css = read('shell/site-mypage.css');
  assert.match(css, /\.ekodi-mypage__tabs\{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none\}/, '휴대폰 세 버튼 한 줄');
  assert.match(css, /\.ekodi-mypage__tab-site\{display:none\}/);
  assert.match(js, /name\.append\(el\('span','ekodi-mypage__tab-site',site\+' '\)\)/);
});

test('단체 관리자 화면(목포노회·함무시찰회): 그 화면의 메뉴 이름으로 탭, 프레임(?embed=my)에는 머리·왼쪽 메뉴 없이 본문만', async () => {
  const mokpo = siteAdminHubMenuForSite('mokpo-presbytery', { role: 'tenant_admin', canManage: true, adminRoot: '/mokpo-presbytery/admin', workspaceAdmin: true });
  assert.deepEqual(mokpo.groups.map((g) => g.label), ['운영관리', '사이트 설정', '소식']);
  assert.deepEqual(mokpo.groups[0].items.map((i) => i.label), ['운영 홈', '임원 승계', '공지사항', '회계보고', '예산', '출석체크']);
  assert.equal(mokpo.groups[0].items[0].href, '/mokpo-presbytery/admin?embed=my');
  for (const item of mokpo.groups[0].items) {
    const path = new URL(item.href, 'https://ekodi.kr').pathname;
    assert.ok(isOrganizationAdminPath(path), `${item.href}: 단체 관리자 화면`);
    assert.ok(SITE_ADMIN_FRAME_ROOT.test(path), `${item.href}: 같은 출처 프레임 허용`);
  }
  const hammu = siteAdminHubMenuForSite('hammu', { platformAdmin: true, adminRoot: '/hammu/admin' });
  assert.deepEqual(hammu.groups.map((g) => g.id), ['organization', 'newsletter'], '서비스 사이트 경로라도 단체 화면이면 그 메뉴(+ 소식지 관리)');
  // 화면 왼쪽 메뉴와 같은 순서·이름
  const page = await organizationAdminPage('/mokpo-presbytery/admin').text();
  const nav = [...page.matchAll(/<a data-section="([a-z]+)" href="[^"]*">([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]).filter(([k]) => k !== 'registrations');
  assert.deepEqual(nav, ORGANIZATION_ADMIN_MENU.map((i) => [i.key, i.label]));
  assert.ok(ORGANIZATION_ADMIN_TENANTS.some((o) => o.base === '/mokpo-presbytery'));
  // embed: 같은 출처 프레임만, 본문만
  const embed = organizationAdminPage('/mokpo-presbytery/admin/finance', { embed: true });
  assert.equal(embed.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match(embed.headers.get('content-security-policy'), /frame-ancestors 'self';/);
  assert.match(await embed.text(), /data-ekodi-admin-embed="my"/);
  const plain = organizationAdminPage('/mokpo-presbytery/admin/finance');
  assert.equal(plain.headers.get('x-frame-options'), 'DENY');
  assert.match(plain.headers.get('content-security-policy'), /frame-ancestors 'none';/);
  assert.doesNotMatch(await plain.text(), /data-ekodi-admin-embed/);
  assert.match(read('organization-admin-page.js'), /ORGANIZATION_ADMIN_TABS_CSS\+ORGANIZATION_ADMIN_EMBED_CSS/);
  assert.match(read('organization-admin-page.js'), /html\[data-ekodi-admin-embed="my"\] \.oa-top,html\[data-ekodi-admin-embed="my"\] \.oa-side\{display:none!important\}/);
  assert.match(read('platform-router-entry-worker.js'), /if\(isOrganizationAdminPath\(url\.pathname\)\)\{if\(\['GET','HEAD'\]\.includes\(request\.method\)&&url\.searchParams\.get\('embed'\)==='my'\)return organizationAdminPage\(url\.pathname,\{embed:true\}\);return injectEkodiShell\(organizationAdminPage\(url\.pathname\),'space','admin'\);\}/);
});

test('SITE-MYPAGE-LINES-001: 모든 사이트 마이페이지에 내 정보·참여현황 한 줄씩, 자체 화면·자체 탭 화면도 같다', () => {
  const js = read('shell/site-mypage.js');
  const css = read('shell/site-mypage.css');
  assert.match(css, /\.ekodi-mypage__line\{display:flex;flex-wrap:nowrap;/);
  assert.match(css, /\.ekodi-mypage__line-text\{[^}]*overflow:hidden;text-overflow:ellipsis;white-space:nowrap\}/);
  assert.match(js, /if\(ownPage\)\{state\.lines\?\.remove\(\);state\.lines=lines;state\.tabs\.after\(lines\);return;\}/, '교회·선교회·동행');
  assert.match(js, /if\(state\.lines\)setHidden\(state\.lines,id!=='my'\)/, '사이트관리 탭에서는 숨긴다');
  assert.match(js, /if\(native\)return runNative\(\);/, '상인회·상권조합');
  assert.match(js, /data\?\.myPage\?String\(my\.roleLabel/, '등급은 서버가 답했을 때만');
  assert.match(js, /const keepNode=[^\n]*\[data-ekodi-mobile-header-spacer\]/, '고정 머리글 빈칸은 숨기지 않는다');
  assert.doesNotMatch(js, /overview=1/, '마이페이지에는 관리 요약이 없다');
  assert.match(read('space/mokdaehumun/my.js'), /'data-section':k==='manage'\?'site':'my'/);
  assert.match(read('prototypes/cgma-my.html'), /#topTabs\[data-ekodi-mypage-lines-shown="1"\]\) \.my-who>span:first-child\{display:none\}/);
});

test('SITE-MYPAGE-EVERY-SITE-001: ?view=my 화면은 본문을 모두 비우고 머리글에 가리지 않는다', () => {
  const js = read('shell/site-mypage.js');
  assert.match(js, /filter\(n=>n!==root&&\(\(outerHead&&n\.tagName==='HEADER'\)\|\|\(!keepNode\(n\)&&!frameNode\(n\)\)\)\)/);
  assert.match(js, /for\(const ms of \[0,1200,3500,8000\]\)setTimeout\(settle,ms\)/);
  assert.doesNotMatch(js, /root\.style\.(?:remove|set)Property\('padding-top'/, '공통 머리글이 넣는 여백은 그대로 둔다');
  assert.match(read('shell/site-mypage.css'), /\.ekodi-mypage\{grid-column:1\/-1;/);
});

test('SITE-MYPAGE-EVERY-SITE-001: 머리글 이름은 지금 주소의 사이트 마이페이지로 간다(구분값이 다른 무역 등도)', () => {
  const header = read('shell/unified-user-auth.js');
  assert.match(header, /\(access\.myUrl\.split\(\/\[\/\?\]\/\)\[1\]\|\|''\)\.toLowerCase\(\)===first\?access\.myUrl:''/);
});

test('SITE-MYPAGE-TIDY-001: 큐티인·공방·체험·메신저도 두 줄과 자기 내용만 보인다', () => {
  const js = read('shell/site-mypage.js');
  assert.match(js, /const VIEW_HIDE=\{qtin:'body>header\.top,body>\.bar'\};/);
  assert.match(js, /const OWN_FOCUS=\{gongbang:'#gb-view'\};/);
  assert.match(js, /function reviveHeader\(\)/);
  assert.match(js, /for\(const ms of \[0,1200,3500\]\)setTimeout\(settle,ms\);/, '로그인 전 화면도 정리');
  assert.match(js, /if\(!touched&&window\.scrollY>0\)window\.scrollTo\(0,0\);/, '이용자가 움직인 뒤에는 화면을 옮기지 않는다');
});
