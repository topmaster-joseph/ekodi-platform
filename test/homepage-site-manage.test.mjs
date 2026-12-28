// HOMEPAGE-SITE-MANAGE-001 (2026-12-28 소유자 지시): /admin 「홈페이지 구독 신청」 → 홈페이지 마이페이지 「사이트관리」
import test from 'node:test';
import assert from 'node:assert/strict';
import { ekodiBizHomepageRoute, homepageAdminViewOptions } from '../ekodibiz-homepage-service-page.js';
import { siteAdminHubMenuForSite, HOMEPAGE_SITE_MANAGE_ITEMS } from '../site-member-menu.js';
import { getAdminMenuItem } from '../admin-menu-registry.js';

const page = async (u) => { const r = ekodiBizHomepageRoute(new Request(u), new URL(u)); return { r, t: await r.text() }; };

test('the /admin left menu no longer carries the homepage subscription panel', () => {
  assert.equal(getAdminMenuItem('homepage-subscriptions'), null);
});

test('homepage 사이트관리 lists the subscription operations for authorized managers only', () => {
  const hub = siteAdminHubMenuForSite('homepage', { platformAdmin: true, canManage: true, adminRoot: '/homepage/admin' });
  assert.deepEqual(hub.groups[0].items.map((i) => i.key), ['requests', 'waiting', 'sales', 'churches']);
  for (const i of HOMEPAGE_SITE_MANAGE_ITEMS) assert.match(i.href, /^\/homepage\/admin\?embed=my&/);
  assert.equal(siteAdminHubMenuForSite('homepage', { adminRoot: '/homepage/admin' }), null);
});

test('embedded view drops site chrome and duplicate tabs, allows same-origin framing only', async () => {
  const { r, t } = await page('https://ekodi.kr/homepage/admin?embed=my&view=requests&f=waiting');
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(t, /<body class="embed">/);
  assert.doesNotMatch(t, /aria-label="사이트관리 화면"/);
  assert.match(t, /filter="waiting"/);
  const full = await page('https://ekodi.kr/homepage/admin');
  assert.match(full.r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(full.t, /aria-label="사이트관리 화면"/);
});

test('church pre-build view uses DB-enforced RPCs and confirms before revoking', async () => {
  const { t } = await page('https://ekodi.kr/homepage/admin?embed=my&view=churches');
  assert.match(t, /id="churchRoot"/);
  for (const rpc of ['church_service_registry_list', 'church_service_issue_preview', 'church_service_revoke_previews']) assert.ok(t.includes(rpc), rpc);
  assert.match(t, /window\.confirm\(name\+'의 미리보기 링크를 모두 취소할까요\?'\)/);
});

test('unknown view and filter values fall back safely', () => {
  assert.deepEqual(homepageAdminViewOptions(new URL('https://ekodi.kr/homepage/admin?view=x&f=<script>')), { embed: false, filter: 'all', view: 'requests' });
});
