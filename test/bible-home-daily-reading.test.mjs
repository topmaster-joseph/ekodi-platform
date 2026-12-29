import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../bible/index.html', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../bible/app.js', import.meta.url), 'utf8');
test('home preserves existing tabs and exposes real reading plan link', () => {
  assert.match(html, /href="\/bible\/plan"/);
  for (const view of ['today', 'reader', 'conversation', 'journey', 'together']) assert.ok(html.includes('data-view="' + view + '"'));
  assert.match(html, /id="dailyReadingStatus" role="status"/);
  assert.match(app, /void loadDailyReadingPlan\(\)/);
  assert.match(app, /todaySelection\(/, 'references come from the shared reading plan, never invented here');
  assert.ok(html.indexOf('id="dailyReadingTitle"') < html.indexOf('id="topicGrid"'), 'today\'s scripture comes first');
});
test('every element the home script uses exists in the page', () => {
  const made = new Set(['loginGate']);
  for (const [, id] of app.matchAll(/\$\('#([A-Za-z]+)'\)/g)) assert.ok(made.has(id) || html.includes(`id="${id}"`), id);
});
test('header shows one login entry owned by the page and the shared account in the same slot', () => {
  const plan = fs.readFileSync(new URL('../bible/plan.html', import.meta.url), 'utf8');
  assert.match(html, /<div class="identity" data-ekodi-header-actions><button id="authButton"[^>]*data-ekodi-page-login/);
  assert.doesNotMatch(html, /로그인 전/);
  assert.doesNotMatch(app, /textContent = .*로그아웃/, 'a page-owned logout label removes the shared logout');
  assert.match(plan, /<div class="plan-account" data-ekodi-header-actions><\/div>/);
});
test('the shared home folding never hides the tab screens', () => {
  // 공통 「더보기」 접기는 첫 구역 뒤를 숨긴다. 이 화면은 구역이 곧 탭이라, 켜져 있으면 탭을 눌러도 빈 화면이 된다.
  assert.match(html, /<html lang="ko" data-ekodi-progressive-home="off">/);
});
