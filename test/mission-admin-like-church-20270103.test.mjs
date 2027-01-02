// SITE-ADMIN-LIKE-CHURCH-001 · MISSION-PRESENTER-001 (2027-01-03 소유자 지시): 선교회 사이트관리 메뉴·진행화면을 에코디교회처럼.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteAdminHubMenuForSite, withPraiseMenu } from '../site-member-menu.js';
import { withLiveMenu } from '../site-live-menu.js';
import { withMinutesMenu } from '../workspace-minutes-core.js';
import { layoutSiteAdminHub } from '../site-admin-hub-layout.js';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const base = withLiveMenu(withMinutesMenu(siteAdminHubMenuForSite('ekodimission', { platformAdmin: true, canManage: true }), 'ekodimission'), 'ekodimission');
const hub = withPraiseMenu(layoutSiteAdminHub(base, 'ekodimission'), 'ekodimission');
const sets = (id) => [...new Set(hub.groups.find((g) => g.id === id).items.map((i) => i.set.label))];

test('「모임」 아랫줄은 교회 「예배」와 같은 순서이고 진행화면이 맨 앞이다', () => {
  assert.deepEqual(sets('gathering'), ['진행화면', '모임자료', '찬양설정', '방송설정', '채널관리', '검색·홍보']);
  assert.equal(hub.groups.filter((g) => g.items.some((i) => i.key === 'praise')).length, 1);
});
test('찬양설정만 맡은 담당자는 그 메뉴 하나만 본다', () => {
  assert.deepEqual(withPraiseMenu(null, 'ekodimission').groups.flatMap((g) => g.items).map((i) => i.key), ['praise']);
});
test('모임자료가 없는 계정에도 찬양설정은 「모임」 안에 한 번 들어간다', () => {
  const only = withPraiseMenu({ groups: [{ id: 'gathering', label: '모임', items: [{ key: 'publishing' }] }] }, 'ekodimission');
  assert.deepEqual(only.groups[0].items.map((i) => i.key).sort(), ['praise', 'publishing']);
});
test('진행화면은 교회형 배치로 열고, 방송 준비실은 그대로 둔다', () => {
  const items = hub.groups.flatMap((g) => g.items), q = (key) => new URL(items.find((i) => i.key === key).href, 'https://ekodi.kr').searchParams;
  for (const key of ['saturday-presenter', 'yearend-presenter', 'activities-presenter']) assert.equal(q(key).get('console'), '1', key);
  assert.equal(q('live-broadcast').get('console'), null);
});
test('진행화면은 준비실 부품을 옮겨 쓰고, 방송을 스스로 시작하지 않는다', () => {
  const js = read('tenant-live.js'), part = js.slice(js.indexOf('/* MISSION-PRESENTER-001'));
  assert.match(part, /params\.get\('console'\)!=='1'/);
  assert.match(part, /live\.append\(panel\)/);
  assert.doesNotMatch(part, /goLiveButton|startHost|innerHTML/);
  assert.match(read('space/ekodimission-my.css'), /\[data-ekodi-site-admin-hub="ekodimission"\] \.ekodi-admin-hub__item\[aria-selected="true"\]/);
});
