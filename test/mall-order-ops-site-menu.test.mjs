import test from 'node:test';
import assert from 'node:assert/strict';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';

const keys = (o) => siteAdminHubMenuForSite('ekodimall', { adminRoot: '/ekodimall/admin', label: '에코디몰', ...o }).groups.flatMap((g) => g.items);

test('에코디몰 사이트관리에서 최고관리자는 주문·발주 관리를 현재 창으로 연다', () => {
  const item = keys({ platformAdmin: true }).find((i) => i.key === 'order-ops');
  assert.deepEqual({ href: item.href, top: item.top }, { href: '/ekodimall/order-ops', top: true });
  assert.equal(keys({ canManage: true, role: 'tenant_admin' }).some((i) => i.key === 'order-ops'), false);
});
