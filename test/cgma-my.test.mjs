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
  assert.match(html, /<header class="header">[\s\S]*cgma-header-tabs/);
  assert.match(html, /<footer data-ekodi-footer><\/footer>/);
  assert.match(html, /src="\/cgma\/site-shell\.js/);
  const js = await readFile(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
  assert.match(js, /\/sosik\/cgma\/my/); assert.match(js, /\/sosik\/cgma\/admin/);
  assert.match(js, /if\(data\?\.canManage\)mine\.items\.push\(NEWSLETTER\.manage\)/, 'publishing only for site managers');
  assert.match(js, /ekodi_token/, 'returns from central login like the CGMA user pages');
  const { newsletterSiteMy } = await import('../ekodi-newsletter-module.js').then(m => ({ newsletterSiteMy: m.renderSiteMy }));
  const site = Object.values((await import('../ekodi-newsletter-module.js')).NEWSLETTER_SITES).find(s => s.slug === 'cgma');
  assert.match(newsletterSiteMy(site), /html\.in-frame body>header\.top/, 'newsletter hides its own chrome inside the My page frame');
});
