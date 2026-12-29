// STORE-PEER-LINK-001 (2026-12-29 소유자 지시): 비비큐 ↔ 피자마루 관리 화면 바로 가기.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { storePeerLink } from '../site-chrome-runtime.js';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';
import { storeAdminScript } from '../store-admin-engine.js';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the link appears only when the account manages the other store too', async () => {
  const both = async () => true, none = async () => false, asked = [];
  assert.deepEqual(await storePeerLink('bbqcg', {}, false, async (_w, t) => { asked.push(t.slug); return true; }), { label: '피자마루 관리', href: '/pizzamaru/?view=my&tab=site' });
  assert.deepEqual(asked, ['pizzamaru']);
  assert.deepEqual(await storePeerLink('pizzamaru', {}, false, both), { label: '비비큐 관리', href: '/bbqcg/?view=my&tab=site' });
  assert.equal(await storePeerLink('bbqcg', {}, false, none), null);
  assert.ok(await storePeerLink('bbqcg', {}, true, none));
  for (const other of ['yogurt', 'jadam', 'ekodi-biz', 'constructor']) assert.equal(await storePeerLink(other, {}, true, both), null, other);
});
test('both screens check the permission and hide the link when signed out', async () => {
  const my = read('shell/site-mypage.js'); assert.match(my, /setHidden\(state\.peer,!ok\)/); assert.match(my, /setHidden\(state\.peer,true\)/);
  const js = await storeAdminScript().text(); assert.match(js, /peerStoreLink/); assert.match(js, /catch\s*\{\s*return;?\s*\}/);
  const keys = siteAdminHubMenuForSite('pizzamaru', { role: 'store_owner', canManage: true, adminRoot: '/pizzamaru/admin' }).groups.flatMap((g) => g.items.map((i) => i.key));
  assert.ok(keys.includes('tax-filing') && keys.includes('staff'));
});
