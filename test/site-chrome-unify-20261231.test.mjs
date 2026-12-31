import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteAdminChromeTarget as t, siteAdminChromeHandoff, SITE_CHROME_HANDOFF_ROOTS } from '../site-admin-chrome-handoff.js';
import { allowOwnFramesInCsp, applyPlatformSecurityHeaders, isSiteMyPageDocument } from '../platform-security-policy.js';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';
import { isFooterTrafficPublicPath } from '../footer-traffic-guarantee.js';
import { isSiteOwnMyPagePath } from '../site-my-footer-stats.js';
import { withInvestChrome } from '../invest-my-workspace.js';
import { INVEST_HEADER_HTML, INVEST_FOOTER_HTML, investIntroPage } from '../invest-access-ui.js';
import { ekodipayAdminHandoff, ekodipayChrome } from '../ekodipay-worker.js';

const req = (path, headers = {}, method = 'GET') => new Request('https://ekodi.kr' + path, { method, headers });
const to = (r) => r.headers.get('x-ekodi-handoff-to');
const doc = { 'sec-fetch-dest': 'document' }, frame = { 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'same-origin' };

test('SITE-CHROME-UNIFY-001: 관리 세부 메뉴는 그 사이트 마이페이지 안에서 열린다', () => {
  assert.equal(t('/learn/admin/documents'), '/learn/?view=my&tab=site&admin=documents');
  assert.equal(t('/singles/admin/edocs'), '/singles/my/?tab=site&admin=edocs');
  assert.equal(t('/ekodichurch/admin/documents'), '/ekodichurch/my/?tab=site&admin=documents');
  assert.equal(t('/ekodimission/admin/members'), '/ekodimission/my/?tab=site&admin=members');
  assert.equal(t('/ekodibiz/admin/publishing/'), '/ekodibiz/?view=my&tab=site&admin=publishing');
  assert.equal(t('/ekodibiz/trade/admin'), '/ekodibiz/trade/?view=my&tab=site');
  assert.equal(t('/invest/admin'), '/invest/my/?tab=site&admin=home');
  assert.equal(t('/singles/admin/overview'), '/singles/my/?tab=site&admin=home');
  for (const root of SITE_CHROME_HANDOFF_ROOTS) { const to = t(`/${root}/admin/overview`); if (to) assert.match(to, /^\/[a-z/]+(?:\?view=my&|\?)tab=site|^\/gongbang\/my\/$/, root); }
});
test('상인회·최고관리자·등록되지 않은 화면·자기 헤더가 있는 자체 화면은 옮기지 않는다', () => {
  for (const p of ['/cgma/admin/documents', '/admin/services', '/admin', '/singles/admin', '/publishing/admin/', '/publishing/admin/settlement', '/books/admin/royalties',
    '/photos/admin/finance', '/photos/admin/overview/x', '/cmpmyi/admin/overview', '/village/dorim3/admin', '/mokpo-presbytery/admin/overview', '/work/admin/x', '/live/admin/x']) assert.equal(t(p), '', p);
});
test('사람이 브라우저로 연 화면만 옮기고, 점검·API 요청은 그대로 둔다', () => {
  const r = siteAdminChromeHandoff(req('/photos/admin/documents', doc));
  assert.equal(r.status, 200); assert.equal(to(r), '/photos/?view=my&tab=site&admin=documents'); assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(siteAdminChromeHandoff(req('/photos/admin/documents', frame)).headers.get('location'), '/photos/admin/documents?embed=my');
  for (const x of [req('/photos/admin/documents'), req('/photos/admin/documents?direct=1', doc), req('/photos/admin/documents?embed=my', frame), req('/photos/admin/documents', { 'sec-fetch-dest': 'empty' }),
    req('/photos/admin/documents', { 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'cross-site' }), req('/photos/admin/documents', doc, 'POST'), req('/photos/', doc)]) assert.equal(siteAdminChromeHandoff(x), null);
});
test('마이페이지는 자기 사이트(같은 출처) 화면만 프레임으로 열 수 있다', () => {
  assert.equal(allowOwnFramesInCsp("default-src 'none'; script-src 'self'"), "default-src 'none'; script-src 'self'; frame-src 'self'");
  assert.equal(allowOwnFramesInCsp("default-src 'none'; frame-src https://a.com"), "default-src 'none'; frame-src 'self' https://a.com");
  assert.equal(allowOwnFramesInCsp("default-src 'self'; frame-src 'none'"), "default-src 'self'; frame-src 'self'");
  assert.equal(allowOwnFramesInCsp("default-src 'self'"), "default-src 'self'");
  const html = () => new Response('', { headers: { 'content-type': 'text/html', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" } });
  const my = applyPlatformSecurityHeaders(html(), req('/singles/my/', doc)).headers;
  assert.match(my.get('content-security-policy'), /frame-src 'self'/); assert.match(my.get('content-security-policy'), /frame-ancestors 'none'/); assert.equal(my.get('x-frame-options'), 'DENY');
  assert.doesNotMatch(applyPlatformSecurityHeaders(html(), req('/singles/groups', doc)).headers.get('content-security-policy'), /frame-src/);
  for (const [p, on] of [['/print/?view=my', true], ['/ekodibiz/trade/?view=my', true], ['/my/', false], ['/admin/?view=my', false], ['/print/', false]]) assert.equal(isSiteMyPageDocument(new URL('https://ekodi.kr' + p)), on, p);
});
test('투자 첫 화면과 마이투자는 같은 헤더·푸터를 쓴다', async () => {
  const home = await investIntroPage().text(), my = withInvestChrome('<body>\n<div><main>x</main></div><script src="/a.js"></script></body>');
  for (const html of [home, my]) { assert.equal(html.split(INVEST_HEADER_HTML).length, 2); assert.equal(html.split(INVEST_FOOTER_HTML).length, 2); }
});
test('에코디페이 관리 화면도 같은 규칙을 따르고, 다른 출처에는 열리지 않는다', () => {
  assert.equal(ekodipayAdminHandoff(req('/ekodipay/admin', doc)).headers.get('location'), '/ekodipay/?view=my&tab=site&admin=home');
  for (const x of [req('/ekodipay/admin'), req('/ekodipay/admin?view=finance', doc), req('/ekodipay/', doc)]) assert.equal(ekodipayAdminHandoff(x), null);
  const page = () => new Response('', { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" } });
  assert.match(ekodipayChrome(req('/ekodipay/admin', frame), page()).headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(ekodipayChrome(req('/ekodipay/checkout', frame), page()).headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(ekodipayChrome(req('/ekodipay/?view=my', doc), page()).headers.get('content-security-policy'), /frame-src 'self'/);
});
test('프레임 안에서는 겹치는 사이트 헤더·푸터를 숨기고 로그인은 바깥 창에서 연다', () => {
  const hub = readFileSync(new URL('../shell/site-admin-hub.js', import.meta.url), 'utf8');
  assert.match(hub, /body>header,body>footer,\.ekc-header,\.ekc-footer/); assert.match(hub, /startsWith\('\/auth\/'\)\)a\.target='_top'/);
});

test('SITE-CHROME-UNIFY-002: 질문값은 aq 로 넘기고, 관리자 인증표는 주소에 남기지 않는다', async () => {
  const r = siteAdminChromeHandoff(req('/ekodimission/admin/publishing?embed=my&channel_connection=youtube&x=%3C/script%3E', doc)), at = new URL(to(r), 'https://ekodi.kr');
  assert.equal(at.pathname + '|' + at.searchParams.get('admin'), '/ekodimission/my/|publishing');
  assert.equal(new URLSearchParams(at.searchParams.get('aq')).get('x'), '</script>'); assert.equal(new URLSearchParams(at.searchParams.get('aq')).has('embed'), false);
  const html = await r.text(); assert.equal(html.split('</script>').length, 2); assert.match(r.headers.get('content-security-policy'), /default-src 'none'; script-src 'nonce-[0-9a-f]{32}'/);
  const code = /<script nonce="[^"]+">([\s\S]*?)<\/script>/.exec(html)[1];
  const run = (hash) => { const saved = {}, went = []; new Function('location', 'sessionStorage', 'URLSearchParams', code)({ hash, replace: (u) => went.push(u) }, { setItem: (k, v) => { saved[k] = v; } }, URLSearchParams); return { saved, to: went[0] }; };
  const admin = run('#ekodi_admin_token=abc.def&ekodi_admin_route=x'); assert.equal(admin.saved['ekodi-auth-token'], 'abc.def'); assert.equal(admin.to, to(r));
  const member = run('#ekodi_token=q&ekodi_type=magiclink'); assert.deepEqual(member.saved, {}); assert.equal(member.to, to(r) + '#ekodi_token=q&ekodi_type=magiclink');
  assert.equal(run('').to, to(r));
  for (const p of ['/photos/admin/documents?direct=1&a=1', '/live/admin?tab=x', '/invest/admin?a=1']) assert.equal(siteAdminChromeHandoff(req(p, doc)), null, p);
});
test('카페·워크·몰: 이름 없는 화면과 헤더 없는 관리 주소를 그 사이트 마이페이지로 잇는다', () => {
  assert.equal(t('/ekodicafe/admin/documents'), '/cafe/?view=my&tab=site&admin=documents'); assert.equal(t('/work/admin'), '/work/?view=my&tab=site&admin=home');
  assert.equal(t('/ekodimall/admin/sales'), '/ekodimall/?view=my&tab=site&admin=sales');
  const hub = siteAdminHubMenuForSite('ekodimall', { platformAdmin: true, canManage: true, adminRoot: '/ekodimall/admin', workspaceAdmin: true });
  assert.deepEqual(hub.extras.map((i) => i.key), ['services', 'languages', 'sales', 'marketing', 'automation']);
  assert.ok(!hub.groups.some((g) => g.items.some((i) => i.key === 'sales')));
});
test('사이트 마이페이지 푸터는 방문 통계를 보여 주기만 하고 방문을 기록하지 않는다', async () => {
  for (const [p, on] of [['/ekodichurch/my/', true], ['/singles/my', true], ['/my/', false], ['/admin/my', false], ['/singles/my/x', false]]) assert.equal(isSiteOwnMyPagePath(p), on, p);
  assert.equal(isFooterTrafficPublicPath('/singles/my/'), false);
  const source = readFileSync(new URL('../site-my-footer-stats.js', import.meta.url), 'utf8'); assert.doesNotMatch(source, /native-visit-beacon/); assert.match(source, /FOOTER_TRAFFIC_FOOTER_SRC/);
});
