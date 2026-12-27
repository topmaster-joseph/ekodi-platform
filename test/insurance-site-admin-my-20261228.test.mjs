// SITE-ADMIN-INSURANCE-MY-001 (2026-12-28 소유자 지시): 에코디보험 관리자 화면을 에코디보험 마이페이지 「사이트관리」 안으로.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';
import { layoutSiteAdminHub } from '../site-admin-hub-layout.js';
import { siteManagementEntry } from '../site-chrome-runtime.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const hub = () => layoutSiteAdminHub(siteAdminHubMenuForSite('insurance', { platformAdmin: true, canManage: true, adminRoot: '/insurance/admin', label: '에코디보험' }), 'insurance');

test('사이트관리 1차 메뉴는 보험 관리 대메뉴, 2차는 소메뉴이고 모두 한 화면(/insurance/admin)을 보기만 바꿔 연다', () => {
  const h = hub();
  assert.deepEqual(h.groups.map((g) => g.label), ['의무보험', '상담관리', '보험업무', '설계사 사이트', '제휴 · 상품', '고객지원']);
  const items = h.groups.flatMap((g) => g.items);
  assert.equal(new Set(items.map((i) => i.key)).size, items.length);
  assert.ok(items.every((i) => i.href === '/insurance/admin' && i.top === false));
  assert.equal(items[0].key, 'duty-due');
  assert.equal(items[0].view.click, '[data-ins-view="duty.due"]');
});

test('관리자 화면의 보기 버튼이 사이트관리 메뉴와 같은 이름(대메뉴.소메뉴)으로 모두 있다', () => {
  const js = read('sites/ekodi-insurance/public/admin-console.js');
  for (const item of hub().groups.flatMap((g) => g.items)) {
    const [main, sub] = item.view.click.match(/"([a-z]+)\.([a-z0-9]+)"/).slice(1);
    assert.match(js, new RegExp(`id: '${main}'[^\\n]*\\['${sub}'`), item.key);
  }
  assert.match(js, /b\.dataset\.insView = `\$\{item\.id\}\.\$\{id\}`/);
});

test('혼자 열면 관리자 인증을 받은 뒤 마이페이지 사이트관리로 옮기고, 프레임 안에서는 본문만 보인다', () => {
  const js = read('sites/ekodi-insurance/public/admin-console.js');
  assert.match(js, /takeHandoff\(\);\n    if \(!embedded && !new URLSearchParams\(location\.search\)\.has\('full'\)\) \{ location\.replace\(myPageTarget\(\)\); return; \}/);
  assert.match(js, /\/insurance\/\?view=my&tab=site/);
  assert.match(js, /\$\('insAdminLogin'\)\.target = '_top'/);
  const css = read('sites/ekodi-insurance/public/admin-console.css');
  assert.match(css, /\.ins-admin-body \[hidden\]\{display:none!important\}/);
  assert.match(css, /html\[data-ins-embed="my"\] \.ins-admin-top/);
  assert.equal(siteManagementEntry('', '/insurance/admin'), '/insurance/?view=my&tab=site');
});
