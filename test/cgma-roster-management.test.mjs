import test from 'node:test';
import assert from 'node:assert/strict';
import { workspaceAdminScript } from '../workspace-admin-page.js';
import { membershipYear } from '../cgma-member-admin.js';
import { readFileSync } from 'node:fs';

// Owner decisions 2026-12-06/07: one '상인회 명단관리' menu, no tabs (승인 대기 + 명단 together),
// 관리자·권한 right under 운영 홈, and a '상인회 정관' menu.
test('CGMA roster management is a single screen without tabs', async () => {
  const s = await workspaceAdminScript().text();
  assert.match(s, /member:\['상인회 명단관리'/);
  assert.doesNotMatch(s, /cgmaRosterTabs|CGMA_ROSTER_TABS/);
  assert.match(s, /section==='member'\)return cgmaMemberAdmin\(\)/);
  assert.match(s, /section==='applications'\)\{location\.replace\(`\$\{adminBase\}\/member`\)/);
  assert.match(s, /CGMA_NAV_ORDER=\['overview','members','bylaws','accounting','member'/);
  assert.match(s, /section==='bylaws'\)return cgmaBylaws\(\)/);
  assert.match(s, /fetch\('\/cgma\/api\/resources\?id=bylaws'/);
});

test('가입연도: 전년 12월 ~ 당해 11월 가입은 당해 연도 회원', () => {
  assert.equal(membershipYear('25.12.01'), '2026');
  assert.equal(membershipYear('25.12.29'), '2026');
  assert.equal(membershipYear('26.06.15'), '2026');
  assert.equal(membershipYear('26.11.30'), '2026');
  assert.equal(membershipYear('26.12.01'), '2027');
  assert.equal(membershipYear('2026-03-05'), '2026');
  assert.equal(membershipYear(''), '');
});

test('member table shows 가입연도 between 납부일자 and 업종 and edits on row click', () => {
  const src = readFileSync(new URL('../cgma-member-admin.js', import.meta.url), 'utf8');
  assert.match(src, /data-sort="joinedAt">납부일자<\/button><\/th><th><button type="button" data-sort="memberYear">가입연도<\/button><\/th><th><button type="button" data-sort="category">업종/);
  assert.match(src, /tr\[data-row\]/);
  assert.match(src, /return startEdit\(Number\(rowHit\.dataset\.row\)\)/);
});

test('상인회 정관은 장·조 탭으로 보고, 공개 정관 주소로 공유한다', () => {
  const s = readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8');
  assert.match(s, /data-bylaw-chapter=/);
  assert.match(s, /data-bylaw-article=/);
  assert.match(s, /data-bylaw-share="doc"/);
  assert.match(s, /PUBLIC_URL='https:\/\/ekodi\.kr\/cgma\/resource\?id=bylaws'/);
  assert.match(s, /navigator\.share/);
  // 첫 화면은 요약 탭, 옆에 정관 탭(장·조 하위 탭)
  assert.match(s, /let current=all\.some\(a=>a\.id===fromHash\)\?fromHash:'summary'/);
  assert.match(s, /data-bylaw-top="summary">요약<\/button>/);
  assert.match(s, /data-bylaw-top="text">정관<\/button>/);
});
