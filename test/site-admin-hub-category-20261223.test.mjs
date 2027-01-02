// SITE-ADMIN-HUB-CATEGORY-001 (2026-12-23 소유자 지시): 사이트관리 하위 메뉴는 분류명으로 보이고,
// 분류명을 누르면 세부 메뉴 탭이, 세부 탭을 누르면 그 아래 내용이 보인다. 같은 분류명은 한 분류로 합친다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';

test('선교회 사이트관리 분류: 선교회 운영 · 소통 · 홍보 · 재무 · 문서 · 운영 · 사이트 설정 (같은 이름 분류 없음)', () => {
  const hub = siteAdminHubMenuForSite('ekodimission', { platformAdmin: true });
  const labels = hub.groups.map((g) => g.label);
  assert.deepEqual(labels, ['선교회 운영', '소통 · 홍보', '재무 · 문서', '연혁', '운영', '사이트 설정']);
  assert.equal(new Set(labels).size, labels.length);
  const comm = hub.groups.find((g) => g.label === '소통 · 홍보').items.map((i) => i.key);
  assert.deepEqual(comm, ['publishing', 'marketing', 'sosik', 'mail', 'languages']);
  const fin = hub.groups.find((g) => g.label === '재무 · 문서').items.map((i) => i.key);
  assert.deepEqual(fin, ['ledger', 'roster', 'consents', 'member-requests', 'finance', 'documents']);
  assert.equal(hub.groups[0].items[0].key, 'saturday');
});

test('화면: 분류 버튼(ekodi-admin-hub__group) → 세부 탭(ekodi-admin-hub__item) → 프레임', () => {
  const src = readFileSync(new URL('../shell/site-admin-hub.js', import.meta.url), 'utf8');
  assert.match(src, /el\('button','ekodi-admin-hub__group',g\.label\)/);
  assert.match(src, /el\('button','ekodi-admin-hub__item',i\.label\)/);
  // SITE-ADMIN-HUB-SPLIT-001 (2026-12-25): 분류를 누르면 첫 세부 메뉴의 내용까지 바로 열린다.
  assert.match(src, /keepInView\(\);return;\}open\(list\[0\]\);\};/);
  assert.doesNotMatch(src, /el\('button','ekodi-admin-hub__group',i\.label\)/, '세부 메뉴를 한 줄에 펼치던 방식(FLAT) 없음');
});
