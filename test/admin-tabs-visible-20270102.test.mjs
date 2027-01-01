import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { markDuplicateHeading } from '../admin-sidebar.js';
const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

// ADMIN-TABS-VISIBLE-001 (2027-01-02 소유자 지시)
test('관리자 탭 줄은 가로로 밀지 않고 줄바꿈해서 모두 보인다', () => {
  for (const name of ['admin-sidebar.js','admin-readable-command.css','admin-ui-principles.css','social-admin.css','campus-actions.css','control-tower-admin.css','control.css','church-reports-admin.css','giving-ledger-view.css','cgma-accounting.css','infra-cost-admin.css','work-admin.css','system-health-admin.css','mail-admin-page.js','tenant-admin-metrics-tabs.js','workspace-admin-page.js','store-admin-engine.js']) {
    assert.doesNotMatch(read(name), /(?:tabs|stage-nav|jump-nav|rail-nav|local-nav)\{[^{}]*overflow-x:(?:auto|scroll)/, name);
  }
  assert.match(read('admin-readable-command.css'), /ADMIN-TABS-VISIBLE-001[\s\S]*flex-wrap:wrap!important/);
  assert.match(read('admin-page-description.js'), /role=tablist[\s\S]*flex-wrap:wrap!important/);
});
test('AI 운영센터는 탭이 맨 위이고 안내·상태 문구를 반복하지 않는다; 오류는 보인다', () => {
  const js = read('ai-ops-admin.js'), css = read('admin-readable-command.css');
  assert.doesNotMatch(js, /aiOpsStageHelp|VERIFIED SIGNALS|30초 자동 갱신/);
  assert.match(js, /auto\.hidden = !error/);
  assert.match(css, /> \.ai-ops-stage-nav \{order:0\}/);
  assert.match(css, /:not\(\[data-aiops-stage="providers"\]\) > \[data-ekodi-provider-card\] \{display:none!important\}/);
});
test('변경 이력은 화면 맨 아래에 남고 삭제되지 않는다', () => {
  const js = read('admin-sidebar.js');
  assert.match(js, /panel\.append\(box\)/);
  assert.match(js, /되돌리기/);
});
test('상단 제목과 같은 첫 제목만 숨기고 다른 제목은 그대로 둔다', () => {
  const run = (title, text) => { let on = null; markDuplicateHeading({ querySelector: () => ({ textContent: text, classList: { toggle: (_, value) => { on = value; } } }) }, { querySelector: () => ({ textContent: title }) }); return on; };
  assert.equal(run('헌법·운영정책', '에코디 헌법·운영정책'), true);
  assert.equal(run('결제·정산', '이번 달 결제'), false);
  assert.equal(run('', ''), false);
});

// ADMIN-ONE-GLANCE-001 (2027-01-02 소유자 지시)
test('긴 관리자 화면은 탭 프리셋으로 나누고, 공급자·라우팅 편집은 한 곳에만 둔다', async () => {
  const { ADMIN_PANEL_TAB_PRESETS: presets } = await import('../admin-sidebar.js');
  for (const key of ['health','finance','api-cost','deployments','structure']) {
    assert.ok(presets[key].length >= 2, key);
    assert.equal(presets[key].filter(tab => tab.default).length, 1, key);
  }
  const center = read('ai-operations-center-admin.js');
  assert.doesNotMatch(center, /\['providers', |\['routing', |data-aic-jump="/);
  assert.match(center, /data-aiops-stage-tab="providers"/);
  const shell = read('admin-shell.html');
  for (const key of ['payments','accounting','structure']) assert.ok(shell.includes(`data-finance-tab="${key}"`), key);
  assert.match(read('admin-readable-command.css'), /ADMIN-LIGHT-SURFACE-001/);
  assert.match(read('system-timeline-admin.js'), /변경 이력을 불러오지 못했습니다/);
});

// ADMIN-PROPOSAL-LIST-001 (2027-01-02 소유자 질문: "24건 세부 사항은 어떻게 봐?")
test('개선 제안은 단추 숫자와 같은 수를 모두 보여주고, 실제 장애 결정과 섞어 세지 않는다', () => {
  const js = read('ai-ops-admin.js');
  assert.match(js, /addEventListener\('click', openProposals\)/);
  assert.match(js, /compact\.textContent = String\(evolutionRecommendations\(\)\.length\)/);
  assert.doesNotMatch(js, /items\.slice\(0, 3\)|data\.decisions \+=/);
  assert.match(js, /function openProposals\(\) \{\s+setStage\('reports'\)/);
});
