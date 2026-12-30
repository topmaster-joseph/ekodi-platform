import test from 'node:test';
import assert from 'node:assert/strict';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';

const keys = (o) => siteAdminHubMenuForSite('ekodimall', { adminRoot: '/ekodimall/admin', label: '에코디몰', ...o }).groups.flatMap((g) => g.items);

test('에코디몰 사이트관리에서 최고관리자는 메뉴를 유지한 채 주문·발주 관리를 아래에 연다', () => {
  const item = keys({ platformAdmin: true }).find((i) => i.key === 'order-ops');
  assert.deepEqual({ href: item.href, top: item.top }, { href: '/ekodimall/order-ops?embed=my', top: false });
  assert.equal(keys({ canManage: true, role: 'tenant_admin' }).some((i) => i.key === 'order-ops'), false);
});

test('몰 페이지는 같은 출처 관리 화면을 프레임으로 열 수 있고, 외부에서는 몰 화면을 프레임에 넣을 수 없다', async () => {
  const { readFile } = await import('node:fs/promises');
  const s = await readFile(new URL('../site-worker.js', import.meta.url), 'utf8');
  const csp = s.slice(s.indexOf('const MALL_CSP = ['), s.indexOf("].join('; ')", s.indexOf('const MALL_CSP = [')));
  assert.match(csp, /"frame-src 'self' /);
  assert.match(csp, /"frame-ancestors 'none'"/);
  assert.match(s, /MALL_MY_EMBED_CSP = MALL_CSP\.replace\("frame-ancestors 'none'", "frame-ancestors 'self'"\)/);
  assert.match(s, /orderOpsEmbed\) \{\s+response\.headers\.set\('X-Frame-Options', 'SAMEORIGIN'\)/);
});

test('사이트관리 프레임의 주문·발주 화면에는 공통 머리글·바닥글을 겹쳐 입히지 않는다', async () => {
  const { isEmbeddedLedgerPage } = await import('../site-shell-worker.js');
  const res = (route, xfo) => new Response('', { headers: { 'x-ekodi-route': route, 'x-frame-options': xfo } });
  assert.equal(isEmbeddedLedgerPage(res('mall-verification-ops', 'SAMEORIGIN')), true);
  assert.equal(isEmbeddedLedgerPage(res('mall-verification-ops', 'DENY')), false);
  assert.equal(isEmbeddedLedgerPage(res('public-ekodi-mall', 'SAMEORIGIN')), false);
});
