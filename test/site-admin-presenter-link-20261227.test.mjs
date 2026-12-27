import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutSiteAdminHub } from '../site-admin-hub-layout.js';
test('2026-12-27: 선교회 사이트관리 모임·행사 › 성탄행사에 진행화면 링크', () => {
  const hub = { groups: [{ id: 'g', label: 'g', items: [{ key: 'christmas', label: '성탄', href: '/mission/admin/activities?activity=christmas' }] }] };
  const out = layoutSiteAdminHub(hub, 'ekodimission');
  const items = out.groups.flatMap(g => g.items);
  const p = items.find(i => i.key === 'christmas-presenter');
  assert.ok(p); assert.equal(p.href, '/ekodichurch/christmas/261225/presenter/'); assert.equal(p.top, true); assert.equal(p.label, '진행화면');
  const none = layoutSiteAdminHub({ groups: [{ id: 'g', label: 'g', items: [{ key: 'saturday', label: 's', href: '/x' }] }] }, 'ekodimission');
  assert.ok(!none.groups.flatMap(g => g.items).some(i => i.key === 'christmas-presenter'));
});
