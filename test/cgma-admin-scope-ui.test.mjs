import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workspaceAdminScript } from '../workspace-admin-page.js';

test('상인회 수입·지출 메뉴는 재무 권한으로 열리고(최고관리자·운영자 포함), 상인회 메뉴만 보인다', async () => {
  const js = await workspaceAdminScript().text();
  assert.match(js, /members:POLICY\.capabilities\.access,accounting:POLICY\.capabilities\.finance,/);
  assert.match(js, /const CGMA_NAV_ORDER=\['overview','members','bylaws','accounting','member',/); // 2026-12-07: 관리자·권한, 상인회 정관 under 운영 홈
  assert.match(js, /\|\|cgmaNav&&window\.matchMedia\('\(max-width:700px\)'\)\.matches;/);
  for (const key of ['mail', 'channels', 'design', 'languages', 'chrome']) assert.doesNotMatch(js.match(/CGMA_NAV_ORDER=\[[^\]]*\]/)[0], new RegExp(`'${key}'`));
});

test('휴대폰 세부내역은 카드로 보여 가로로 잘리지 않는다', () => {
  const css = readFileSync(new URL('../cgma-accounting.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(max-width:600px\)\{[\s\S]*table\.ledger thead\{display:none\}/);
  assert.match(readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8'), /cgma-accounting-ui\.js\?v=accounting-20261207b/);
});

test('저장 후 안내는 문자열만 표시한다([object Object] 방지)', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /const doneText = typeof note === 'string' && note \? note : done \|\| '저장했습니다\.'; message\(doneText\)/);
});
