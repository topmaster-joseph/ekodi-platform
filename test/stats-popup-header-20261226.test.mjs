// EKODI-STATS-001 v4 · MISSION-HEADER-ONE-SCREEN-001 · MISSION-FOOTER-TRIM-001 (2026-12-26 소유자 지시)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleTrafficIntelligence } from '../traffic-intelligence-control.js';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('에코디통계 링크는 방문 통계 줄 「UTC 기준」 옆 괄호 속, 팝업은 통계 링크를 새 탭으로·바깥 클릭 시 닫힘', () => {
  const strip = read('shell/stats-strip.js'), footer = read('shell/user-ui-footer.js'), css = read('shell/stats-strip.css');
  assert.match(footer, /appendText\(note,'span','','ekodi-footer-traffic__stats'\)\.setAttribute\('data-ekodi-stats-anchor','v4'\)/);
  assert.match(footer, /detail:\{siteId:data\.siteId,scope,data\}/);
  assert.match(strip, /anchor\.replaceChildren\(document\.createTextNode\(' \('\),a,document\.createTextNode\('\)'\)\)/);
  assert.match(strip, /a\.target='_blank';a\.rel='noopener'/);
  assert.match(strip, /box\.addEventListener\('click',event=>\{if\(!card\.contains\(event\.target\)\)close\(\);\}\)/);
  assert.match(strip, /event\.key==='Escape'/);
  assert.match(strip, /function siteSection\(data\)/); assert.match(strip, /function briefSection\(data\)/);
  assert.doesNotMatch(strip, /innerHTML|\.style\.|cssText|eval\(/);
  assert.match(css, /\.ekodi-stats-pop\.is-open\{/); assert.match(css, /@media \(max-width:560px\)/);
});

test('public-summary: 이 사이트 최근 7일 일별(5 미만 숨김) 추가', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const env = { DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: [{ day: today, sessions: 12 }] }) }) }) } };
  const r = await handleTrafficIntelligence(new Request('https://ekodi.kr/api/telemetry/public-summary?site_path=ekodimission&site_id=root'), env);
  const j = await r.json();
  assert.equal(j.status, 'ready');
  assert.equal(j.recent7.length, 7);
  assert.deepEqual(j.recent7[6], { day: today, label: '12', value: 12, suppressed: false });
  assert.equal(j.recent7[0].value, 0);
});

test('선교회 머리글: 메뉴 모두 한 화면(접는 메뉴 숨김), 상단 고정 · 바닥글 소식지·마이페이지 링크 삭제', () => {
  const css = read('space/ekodimission-shell.css'), shell = read('space/ekodimission-shell.js');
  const block = css.slice(css.indexOf('MISSION-HEADER-ONE-SCREEN-001'));
  assert.match(block, /\.mission-site-header\{position:sticky;top:0;z-index:90/);
  assert.match(block, /\.mission-site-header nav>\.mission-nav-more,\.mission-site-header nav>\.mission-nav-mobile\{display:none!important\}/);
  assert.match(block, /grid-auto-flow:column;grid-auto-columns:minmax\(0,1fr\)/);
  assert.doesNotMatch(shell, /anchor\('\/ekodimission\/my\/',christmasT\('마이페이지'/);
  assert.doesNotMatch(shell, /anchor\('\/ekodichurch\/my\/\?tab=newsletter'/);
});

test('MISSION-HEADER-MEMBER-ROW-002 · MISSION-FOOTER-COPY-001: 로그인 이름은 첫 줄, 메뉴는 둘째 줄 · 바닥글은 항목 이름과 함께', () => {
  const css = read('space/ekodimission-shell.css'), shell = read('space/ekodimission-shell.js');
  assert.match(css, /\.mission-auth-actions\.is-member,[^{]*\{grid-column:2;grid-row:1/);
  assert.doesNotMatch(css, /\.is-member\{grid-column:1\/-1;grid-row:2/);
  assert.match(shell, /매주 토요일 오전 11시 \(특별모임은 따로 안내\)/);
  assert.match(shell, /선교회 후원금은 영수증을 발급하지 않습니다/);
});

test('MISSION-CHROME-SAME-001: 묵상 포함 모든 화면에서 로그인 표시는 머리글 한 자리, 로그인·로그아웃 버튼은 같은 크기', () => {
  const css = read('space/ekodimission-shell.css'), shell = read('space/ekodimission-shell.js');
  assert.match(shell, /const target=document\.querySelector\('\.mission-site-header'\);/);
  assert.doesNotMatch(shell, /mountDevotionAuthNextToAdmin/);
  assert.match(css, /\.mission-auth-button,\.mission-site-header \.mission-auth-actions \.mission-auth-logout\{box-sizing:border-box;[^}]*height:34px/);
});
