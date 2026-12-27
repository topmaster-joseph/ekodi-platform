// CHANNEL-TABS-SPLIT-001 (2026-12-27 소유자 지시): 채널관리와 방송설정이 겹치지 않고, 검색·홍보는 독립 메뉴.
import test from 'node:test';
import assert from 'node:assert/strict';
import { siteAdminCatalog } from '../site-chrome-runtime.js';
import { withGrowthMenu } from '../site-live-menu.js';
import { mountChannelCenterTabs } from '../channel-center-tabs-ui.js';
const sites = siteAdminCatalog({ tenants: [{ slug: 'ekodi-church', name: '교회', status: 'active' }, { slug: 'cgma', name: '상인회', status: 'active' }] }).sites;
const keys = (subject) => sites.find((s) => s.subject === subject).groups.flatMap((g) => g.items.map((i) => i.key));
test('검색·홍보는 채널관리·방송설정 바로 옆 독립 메뉴이고 한 번만 생긴다', () => {
  const church = keys('ekodi-church'); assert.equal(church[church.indexOf('publishing') + 1], 'publishing-growth');
  const cgma = keys('cgma'); assert.deepEqual(cgma.slice(cgma.indexOf('publishing'), cgma.indexOf('publishing') + 3), ['publishing', 'live-broadcast', 'publishing-growth']);
  for (const s of sites) assert.ok(s.groups.flatMap((g) => g.items).filter((i) => i.key === 'publishing-growth').length <= 1, s.subject);
});
test('채널관리 권한이 없으면 생기지 않고, 원래 메뉴를 바꾸지 않는다', () => {
  const none = { groups: [{ id: 'praise', items: [{ key: 'praise' }] }] }; assert.equal(withGrowthMenu(none, 'ekodi-church'), none);
  const hub = { groups: [{ id: 'c', items: [{ key: 'publishing', label: '채널관리', href: '/x' }] }] };
  assert.equal(withGrowthMenu(hub, 'ekodimall'), hub); withGrowthMenu(hub, 'cgma'); assert.equal(hub.groups[0].items.length, 1);
  assert.equal(withGrowthMenu(withGrowthMenu(hub, 'cgma'), 'cgma').groups[0].items.length, 2);
});
test('채널관리 안쪽 탭에 방송 송출 버튼을 보이지 않는다', () => assert.match(mountChannelCenterTabs.toString(), /if \(id === 'live'\) button\.hidden = true/));
