import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workspaceAdminScript } from '../workspace-admin-page.js';

test('상인회 수입·지출 메뉴는 재무 권한으로 열리고(최고관리자·운영자 포함), 상인회 메뉴만 보인다', async () => {
  const js = await workspaceAdminScript().text();
  assert.match(js, /members:POLICY\.capabilities\.access,accounting:POLICY\.capabilities\.finance,/);
  assert.match(js, /const CGMA_NAV_ORDER=\['overview','members','bylaws','accounting','member',/); // 2026-12-07: 관리자·권한, 상인회 정관 under 운영 홈
  // 2026-12-10 ADMIN-MOBILE-TABS-001: 휴대폰에서는 접는 대신 허용된 메뉴를 가로 탭 버튼 한 줄로 보인다.
  assert.match(js, /document\.documentElement\.dataset\.ekodiAdminMobileTabs='true'/);
  assert.doesNotMatch(js, /compactMission/);
  for (const key of ['mail', 'channels', 'design', 'languages', 'chrome']) assert.doesNotMatch(js.match(/CGMA_NAV_ORDER=\[[^\]]*\]/)[0], new RegExp(`'${key}'`));
});

test('휴대폰 세부내역·예산표는 PC처럼 한 줄 표로 보이고 옆으로 밀어 본다(칸 겹침 없음)', () => {
  const css = readFileSync(new URL('../cgma-accounting.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /table\.ledger thead\{display:none\}/, '카드형 전환 없음');
  assert.match(css, /\.cgma-acc-table table\.ledger\{min-width:720px\}/);
  assert.match(css, /\.cgma-acc-table table\.budget\{min-width:640px\}/);
  assert.match(css, /\.cgma-acc-table\{overflow-x:auto/);
  assert.match(readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8'), /cgma-accounting-ui\.js\?v=accounting-20261219-carrylines/);
});

test('저장 후 안내는 문자열만 표시한다([object Object] 방지)', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /const doneText = typeof note === 'string' && note \? note : done \|\| '저장했습니다\.'; message\(doneText\)/);
});
