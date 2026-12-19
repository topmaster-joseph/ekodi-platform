import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 2026-12-09 회장 요청(모바일 캡처): 도구줄 한 줄, 세 카드 한 줄·작은 글씨 삭제, 미분류 문구 삭제,
// '총무 관리'는 제목 옆 괄호로, '사용자 화면'이 ekodi.kr 첫 화면으로 가던 문제.
const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../cgma-accounting.css', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8');

test('toolbar holds 조회 연도, 원본 문서, 새로고침, 인쇄 on one line', () => {
  const bar = ui.slice(ui.indexOf('<div class="cgma-acc-toolbar">'), ui.indexOf('</header>'));
  for (const id of ['cgmaAccYear', 'cgmaAccSource', 'cgmaAccRefresh', 'cgmaAccPrint']) assert.ok(bar.includes(`id="${id}"`), id);
  assert.match(css, /\.cgma-acc-toolbar\{display:flex;flex-wrap:nowrap/);
});

test('three totals in one row with no hint text; 미분류 only when there is something unclassified', () => {
  assert.doesNotMatch(ui, /'모두 분류됨'|'세부내역 기준'|<small>\$\{esc\(hint\)\}<\/small>/);
  assert.match(ui, /\['총수입', won\(s\.income\.actual\), 'in'\],\n\s*\['총지출', won\(s\.spent \?\? s\.expense\.actual\), 'out'\],\n\s*\['현재 잔액', won\(s\.balance\), 'balance'\],/);
  assert.match(ui, /\+ \(unclassified \? `<article class="cgma-acc-unclassified"/);
  assert.match(css, /\.cgma-acc-cards\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important/);
});

test('role shows beside the page title in parentheses', () => {
  assert.match(ui, /tag\.textContent = `\(\$\{roleText\}\)`/);
  assert.doesNotMatch(ui, /id="cgmaAccRole"/);
});

test('사용자 화면 on a customer domain goes to that domain, not the ekodi.kr home', () => {
  const src = admin.slice(admin.indexOf('function workspacePublicUrl()'), admin.indexOf('}', admin.indexOf('function workspacePublicUrl()')) + 1);
  const make = (alias, base, service, origin) => new Function('HOST_ALIAS_PREFIX', 'base', 'service', 'location', `${src};return workspacePublicUrl();`)(alias, base, service, { origin });
  assert.equal(make('/cgma', '', '', 'https://cgma.or.kr'), 'https://cgma.or.kr/');
  assert.equal(make('', '/cgma', '', 'https://ekodi.kr'), 'https://ekodi.kr/cgma');
  assert.equal(make('', '/mnubiz', 'trade', 'https://ekodi.kr'), 'https://ekodi.kr/mnubiz/trade');
});

test('logged-in proof waits for the role beside the page title, not the removed badge', () => {
  const wf = readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml', import.meta.url), 'utf8');
  assert.match(wf, /\{"type":"waitFor","selector":"#pageTitle \.cgma-acc-role","timeoutMs":10000\}/);
  assert.doesNotMatch(wf, /"selector":"#cgmaAccRole"/);
});
