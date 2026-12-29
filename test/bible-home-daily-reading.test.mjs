import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../bible/index.html', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../bible/app.js', import.meta.url), 'utf8');
const start = app.indexOf('async function loadDailyReadingPlan()');
const end = app.indexOf('\nasync function loadToday()', start);
assert.ok(start >= 0 && end > start);
const source = app.slice(start, end);
function fixture(payload, ok = true) {
  const status = {};
  const list = { hidden: true, replaceChildren(...children) { this.children = children; } };
  const calls = [];
  const context = vm.createContext({
    $: selector => selector === '#dailyReadingStatus' ? status : list,
    BASE_PATH: '/bible',
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'Asia/Seoul' }) }) },
    document: { createElement: () => ({ textContent: '' }) },
    fetch: async url => { calls.push(url); return { ok, json: async () => payload }; },
    encodeURIComponent,
  });
  return { status, list, calls, run: () => vm.runInContext(source + '\nloadDailyReadingPlan()', context) };
}
test('home preserves existing tabs and exposes real reading plan link', () => {
  assert.match(html, /href="\/bible\/plan"/);
  for (const view of ['today', 'reader', 'conversation', 'journey', 'together']) assert.ok(html.includes('data-view="' + view + '"'));
  assert.match(html, /id="dailyReadingStatus" role="status"/);
  assert.match(app, /void loadDailyReadingPlan\(\)/);
});
test('canonical API references rendered as text, with local timezone', async () => {
  const f = fixture({ date: '2026-12-18', readings: [{ label: '말씀 A' }, { label: '<img src=x onerror=evil>' }] });
  await f.run();
  assert.equal(f.calls[0], '/bible/api/bible/plans/mccheyne/today?tz=Asia%2FSeoul');
  assert.equal(f.list.hidden, false);
  assert.equal(f.list.children[1].textContent, '<img src=x onerror=evil>');
  assert.match(f.status.textContent, /2026-12-18/);
});
test('catch-up and API failures do not manufacture references', async () => {
  const catchup = fixture({ catchUp: true, readings: [] });
  await catchup.run();
  assert.equal(catchup.list.hidden, true);
  assert.match(catchup.status.textContent, /다시 읽는/);
  const err = fixture({}, false);
  await err.run();
  assert.equal(err.list.hidden, true);
  assert.match(err.status.textContent, /읽기표를 열어/);
  const malformed = fixture({ readings: [{ label: null }] });
  await malformed.run();
  assert.equal(malformed.list.hidden, true);
});
test('header shows one login entry owned by the page and the shared account in the same slot', () => {
  const plan = fs.readFileSync(new URL('../bible/plan.html', import.meta.url), 'utf8');
  assert.match(html, /<div class="identity" data-ekodi-header-actions><button id="authButton"[^>]*data-ekodi-page-login/);
  assert.doesNotMatch(html, /로그인 전/);
  assert.match(plan, /<div class="plan-account" data-ekodi-header-actions><\/div>/);
});
