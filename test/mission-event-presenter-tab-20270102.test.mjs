// EVENT-PRESENTER-TAB-001 (2027-01-02 소유자 지시): 모임·행사별 「진행화면」 탭은 항상, 겹치는 메뉴·문구는 한 번만.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';
import { withLiveMenu } from '../site-live-menu.js';
import { layoutSiteAdminHub } from '../site-admin-hub-layout.js';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const hub = layoutSiteAdminHub(withLiveMenu(siteAdminHubMenuForSite('ekodimission', { platformAdmin: true, canManage: true }), 'ekodimission'), 'ekodimission');
const all = hub.groups.flatMap((g) => g.items);

test('토요모임은 첫 화면, 행사는 저마다 마지막 탭이 진행화면이다', () => {
  const events = hub.groups.find((g) => g.id === 'events').items, sets = new Map();
  for (const i of events) sets.set(i.set.id, [...(sets.get(i.set.id) || []), i]);
  assert.ok(sets.size >= 3);
  assert.equal(all[0].key, 'saturday-presenter');
  for (const [id, list] of sets) assert.deepEqual([list.at(-1).label, list.filter((i) => i.label === '진행화면').length], ['진행화면', 1], id);
  const sat = new URL(all.find((i) => i.key === 'saturday-presenter').href, 'https://ekodi.kr');
  assert.deepEqual([sat.pathname, sat.searchParams.get('mode'), sat.searchParams.get('embed'), sat.searchParams.get('activity')], ['/mission/live/', 'studio', 'my', 'saturday']);
});
test('그 모임 메뉴가 없는 계정에는 진행화면도 없다', () => {
  const only = { groups: [{ id: 'g', label: 'g', items: [{ key: 'live-broadcast', label: 'x', href: '/mission/live/?mode=studio&embed=my' }] }] };
  const keys = layoutSiteAdminHub(only, 'ekodimission').groups.flatMap((g) => g.items).map((i) => i.key);
  assert.deepEqual(keys, ['live-broadcast', 'publishing-live']);
});
test('송출 채널은 준비실의 송출 탭을 바로 열고, 한 번만 보인다', () => {
  const live = all.filter((i) => i.label === '송출 채널 · 스트림 키');
  assert.equal(live.length, 1);
  assert.match(live[0].href, /^\/mission\/live\/\?.*studioTab=delivery/);
  assert.equal(live[0].view.studio, 'wide', '휴대폰에서는 내용 높이를 따른다');
});
test('진행화면으로 연 준비실은 고른 모임으로 고정된다', () => {
  assert.match(read('tenant-live.js'), /\|\|NAMES\[params\.get\('activity'\)\]\|\|asked!==MAIN\)/);
});
test('마이페이지 가운데 탭에는 머리글과 겹치는 메뉴를 두지 않는다', () => {
  const page = read('space/ekodimission-my.page');
  const shown = [...page.matchAll(/data-my-tab="(\w+)"(?! data-my-in-header)/g)].map((m) => m[1]);
  assert.deepEqual(shown, ['saturday', 'giving', 'participation', 'newsletter', 'admin']);
  assert.match(read('space/ekodimission-my.css'), /\.my-tabs button\[data-my-in-header\]\{display:none\}/);
});
test('지난 행사는 「종료」로 보이고 행사 이름 옆에 내부 키를 적지 않는다', () => {
  const js = read('workspace-admin-page.js');
  assert.match(js, /activityEnded\?'종료'/);
  assert.doesNotMatch(js, /ae\(a\.title\)\+' · '\+ae\(a\.activity_key\)/);
});
test('「모임」은 진행화면·모임자료 순서이고, 옛 탭 주소는 모임자료로 이어진다 (2027-01-03)', () => {
  assert.deepEqual(hub.groups[0].items.slice(0, 2).map((i) => i.label), ['진행화면', '모임자료']);
  for (const key of ['saturday-edit', 'saturday-output']) assert.equal(hub.aliases[key], 'saturday', key);
});
