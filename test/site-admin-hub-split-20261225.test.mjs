// SITE-ADMIN-HUB-SPLIT-001 (2026-12-25 소유자 지시): 선교회 사이트관리 1차 메뉴 = 실제 기능, 2차 = 화면 안 탭·구역.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';
import { withLiveMenu } from '../site-live-menu.js';
import { withMinutesMenu } from '../workspace-minutes-core.js';
import { layoutSiteAdminHub, SITE_ADMIN_HUB_LAYOUTS, SITE_ADMIN_HUB_DROPPED } from '../site-admin-hub-layout.js';

const full = (ctx = { platformAdmin: true, canManage: true }) => withLiveMenu(withMinutesMenu(siteAdminHubMenuForSite('ekodimission', ctx), 'ekodimission'), 'ekodimission');
const items = (hub) => hub.groups.flatMap((g) => g.items);

test('1차 메뉴는 기능 이름이고 2차 메뉴 키는 겹치지 않는다', () => {
  const hub = layoutSiteAdminHub(full(), 'ekodimission');
  assert.deepEqual(hub.groups.map((g) => g.label), ['모임 · 행사', '방송 · 채널', '소식 · 메일', '재정', '회원 · 권한', '문서', '연혁관리', '설정']);
  const keys = items(hub).map((i) => i.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(new Set(hub.groups.map((g) => g.id)).size, hub.groups.length);
});

test('SITE-ADMIN-HUB-3LEVEL-001: 1차는 기능, 행사 이름은 2차에만 있고 예전 주소 키는 그대로다', () => {
  const hub = layoutSiteAdminHub(full(), 'ekodimission');
  const events = hub.groups.find((g) => g.id === 'events');
  assert.deepEqual([...new Set(events.items.map((i) => i.set.label))], ['토요모임', '송년모임', '성탄행사', '그 밖의 행사']);
  const keys = new Set(items(hub).map((i) => i.key));
  for (const k of ['saturday', 'yearend', 'yearend-share', 'christmas', 'activities', 'live-broadcast', 'publishing', 'publishing-live', 'finance', 'members']) assert.ok(keys.has(k), k);
  assert.equal(items(hub).filter((i) => i.label === '송출 채널 · 스트림 키').length, 1, '송출 채널은 한 곳에만');
  for (const i of items(hub)) assert.ok(i.set?.id && i.set?.label, i.key);
});

test('SITE-ADMIN-HUB-ONCE-001: 여는 동안 한 번만 그리고, 권한 응답을 다시 묻지 않는다', () => {
  const hub = readFileSync(new URL('../shell/site-admin-hub.js', import.meta.url), 'utf8'), my = readFileSync(new URL('../shell/site-mypage.js', import.meta.url), 'utf8');
  assert.match(hub, /if\(willBeAdopted\(host\)\)/);
  assert.match(hub, /given\.user===s\.user\?\.id/, '다른 계정의 응답은 쓰지 않는다');
  assert.match(my, /host\.__ekodiHubAccess=\{user:s\.user\.id,data\}/);
  assert.match(readFileSync(new URL('../space-worker.js', import.meta.url), 'utf8'), /data-my-opening="site"/);
  assert.match(readFileSync(new URL('../space/ekodimission-my.js', import.meta.url), 'utf8'), /setTimeout\(reveal/, '준비가 늦어도 화면은 열린다');
});

test('원래 메뉴는 빠짐없이 놓이고, 뺀 메뉴는 정해 둔 것뿐이다', () => {
  const placed = new Set(SITE_ADMIN_HUB_LAYOUTS.ekodimission.flatMap((m) => m.panes.map((p) => p.from)));
  const missing = items(full()).map((i) => i.key).filter((k) => !placed.has(k));
  assert.deepEqual(missing.sort(), Object.keys(SITE_ADMIN_HUB_DROPPED.ekodimission).sort());
  assert.equal(layoutSiteAdminHub(full(), 'ekodimission').aliases.marketing, 'publishing');
});

test('배치는 권한을 넓히지 않는다: 없는 메뉴는 생기지 않고, 새 메뉴는 남고, 읽기 전용은 등록 양식을 감춘다', () => {
  const only = { groups: [{ id: 'a', label: '재무', items: [{ key: 'ledger', label: '원장 (읽기)', href: '/l', readOnly: true }, { key: 'brand-new', label: '새 기능', href: '/n' }] }] };
  const hub = layoutSiteAdminHub(only, 'ekodimission');
  assert.deepEqual(items(hub).map((i) => i.key), ['ledger', 'brand-new']);
  assert.equal(hub.groups[0].items[0].label, '수입지출 원장 (읽기)');
  const hrefs = new Set(items(full({ role: 'marketing_manager', canManage: true })).map((i) => i.href));
  const bare = (h) => h.split('?')[0];
  const paths = new Set([...hrefs].map(bare));
  for (const i of items(layoutSiteAdminHub(full({ role: 'marketing_manager', canManage: true }), 'ekodimission'))) assert.ok(hrefs.has(i.href) || (i.view.query && paths.has(bare(i.href))), i.key);
  assert.equal(layoutSiteAdminHub(null, 'ekodimission'), null);
  assert.equal(layoutSiteAdminHub(only, 'ekodi-church'), only, '교회는 자체 묶음을 그대로 쓴다');
});

test('보기 선택자는 규칙으로 새지 않는 안전한 값이고, 공통 모듈이 한 번 더 거른다', () => {
  for (const p of SITE_ADMIN_HUB_LAYOUTS.ekodimission.flatMap((m) => m.panes)) {
    for (const s of [...(p.view.hide || []), p.view.click, p.view.active, p.view.off, p.view.open].filter(Boolean)) assert.match(s, /^[^{}@;<\\]{1,240}$/, `${p.key} ${s}`);
  }
  const js = readFileSync(new URL('../shell/site-admin-hub.js', import.meta.url), 'utf8');
  assert.ok(js.includes('const SELECTOR=/^[^{}@;<\\\\]{1,240}$/;'));
  assert.doesNotMatch(js, /메뉴를 고르면 아래에서 바로 열립니다/);
  const src = readFileSync(new URL('../site-chrome-runtime.js', import.meta.url), 'utf8');
  assert.ok(src.indexOf('applyAccessToMenu(body.adminHub') < src.indexOf('layoutSiteAdminHub(body.adminHub'), '권한을 거른 뒤에 배치한다');
});
