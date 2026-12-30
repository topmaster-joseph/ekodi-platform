import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../bible-worker.js';
import { BOOKS } from '../bible/books.js';
import {
  PACE_IDS, addDays, buildPace, paceMissed, paceProgress, paceReadingsForDate, localDate, planDayIndex, readingsForDate, monthTable, progressSummary, missedReadings, isIsoDate, safeTimezone, validatePlan,
} from '../bible/reading-plan.js';

// The EKODI shell injector uses the Workers HTMLRewriter; pass responses through in Node.
if (typeof globalThis.HTMLRewriter === 'undefined') globalThis.HTMLRewriter = class { on() { return this; } transform(response) { return response; } };

const plan = JSON.parse(fs.readFileSync(new URL('../bible/data/plans/mccheyne.json', import.meta.url), 'utf8'));
const NT_START = BOOKS.findIndex(b => b.id === 'MAT');
const krv = id => JSON.parse(fs.readFileSync(new URL(`../bible/data/krv/${id}.json`, import.meta.url), 'utf8'));

test('M\'Cheyne plan has 365 days of four readings with provenance', () => {
  assert.equal(validatePlan(plan), true);
  assert.equal(plan.days.length, 365);
  assert.equal(plan.provenance.license, 'Apache-2.0');
  assert.match(plan.provenance.commit, /^[0-9a-f]{40}$/);
});

test('every verse of the Old Testament is read once and the New Testament and Psalms twice (KRV versification)', () => {
  const counts = new Map();
  const cache = new Map();
  const chapterOf = (book, chapter) => {
    if (!cache.has(book)) cache.set(book, krv(book));
    const found = cache.get(book).chapters.find(c => c.chapter === chapter);
    assert.ok(found, `${book} ${chapter} exists in KRV`);
    return found;
  };
  for (const day of plan.days) for (const reading of day) for (const seg of reading.segments) {
    const ch = chapterOf(seg.book, seg.chapter);
    const last = ch.verses.at(-1).verse;
    const from = seg.verseStart || 1;
    const to = seg.verseEnd ? Math.min(seg.verseEnd, last) : last;
    for (let v = from; v <= to; v += 1) {
      const key = `${seg.book}.${seg.chapter}.${v}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  const problems = [];
  BOOKS.forEach((book, index) => {
    const expected = index >= NT_START || book.id === 'PSA' ? 2 : 1;
    for (const ch of krv(book.id).chapters) for (const { verse } of ch.verses) {
      const got = counts.get(`${book.id}.${ch.chapter}.${verse}`) || 0;
      if (got !== expected) problems.push(`${book.id} ${ch.chapter}:${verse}=${got}`);
    }
  });
  assert.deepEqual(problems, []);
});

test('dates match the BibleGateway M\'Cheyne calendar samples', () => {
  const mar1 = readingsForDate(plan, '2019-03-01');
  assert.deepEqual(mar1.readings.map(r => r.source), ['Exodus 12:22-51', 'Luke 15', 'Job 30', '1 Corinthians 16']);
  const nov17 = readingsForDate(plan, '2019-11-17');
  assert.deepEqual(nov17.readings.map(r => r.label), ['역대상 9-10', '히브리서 12', '아모스 6', '누가복음 1:39-80']);
  assert.equal(readingsForDate(plan, '2026-01-01').readings[0].label, '창세기 1');
  assert.equal(readingsForDate(plan, '2026-12-31').readings[1].label, '요한계시록 22');
});

test('leap day is a catch-up day and March 1 keeps its standard reading', () => {
  const leap = readingsForDate(plan, '2028-02-29');
  assert.equal(leap.catchUp, true);
  assert.equal(leap.readings.length, 0);
  assert.equal(readingsForDate(plan, '2028-03-01').dayNumber, 60);
  assert.equal(planDayIndex('2027-03-01'), 59);
  assert.equal(isIsoDate('2027-02-29'), false);
  assert.equal(monthTable(plan, 2028, 2).rows.length, 29);
  assert.equal(monthTable(plan, 2027, 2).rows.length, 28);
});

test('two-year plan alternates family and secret readings', () => {
  const y1 = readingsForDate(plan, '2027-01-01', { mode: 'two-year', startYear: 2027 });
  const y2 = readingsForDate(plan, '2028-01-01', { mode: 'two-year', startYear: 2027 });
  assert.deepEqual(y1.readings.map(r => r.label), ['창세기 1', '마태복음 1']);
  assert.deepEqual(y2.readings.map(r => r.label), ['에스라 1', '사도행전 1']);
  assert.equal(y2.planYear, 2);
});

test('participant timezone decides today\'s calendar date', () => {
  const instant = new Date('2026-12-14T16:30:00Z');
  assert.equal(localDate('Asia/Seoul', instant), '2026-12-15');
  assert.equal(localDate('America/Los_Angeles', instant), '2026-12-14');
  assert.equal(safeTimezone('Not/AZone'), 'Asia/Seoul');
});

test('progress and missed readings never touch the standard plan', () => {
  const before = JSON.stringify(plan.days);
  const done = ['2026-01-01|family-1', '2026-01-01|family-2', '2026-01-01|secret-1', '2026-01-01|secret-2', '2026-02-29|family-1'];
  const summary = progressSummary(plan, done, { year: 2026 });
  assert.equal(summary.completed, 4);
  assert.equal(summary.total, 1460);
  const missed = missedReadings(plan, done, '2026-01-03');
  assert.deepEqual(missed.map(m => `${m.date}|${m.column}`), ['2026-01-02|family-1', '2026-01-02|family-2', '2026-01-02|secret-1', '2026-01-02|secret-2']);
  assert.equal(JSON.stringify(plan.days), before);
});

const env = { DATA_ENABLED: 'false', DATA_MODE: 'test' };

test('reading plan API answers beneath /bible', async () => {
  const list = await worker.fetch(new Request('https://ekodi.kr/bible/api/bible/plans'), env);
  assert.equal(list.status, 200);
  const { plans } = await list.json();
  assert.equal(plans[0].id, 'mccheyne');
  assert.deepEqual(plans[1].modes.map(mode => mode.days), [90, 180, 365]);
  const day = await worker.fetch(new Request('https://ekodi.kr/bible/api/bible/plans/mccheyne/day?date=2019-11-17'), env);
  const body = await day.json();
  assert.equal(day.status, 200);
  assert.equal(body.readings[3].label, '누가복음 1:39-80');
  const today = await worker.fetch(new Request('https://ekodi.kr/bible/api/bible/plans/mccheyne/today?tz=Asia/Seoul'), env);
  assert.equal(today.status, 200);
  assert.equal((await today.json()).timezone, 'Asia/Seoul');
  const month = await worker.fetch(new Request('https://ekodi.kr/bible/api/bible/plans/mccheyne/month?year=2028&month=2'), env);
  assert.equal((await month.json()).rows.length, 29);
  assert.equal((await worker.fetch(new Request('https://ekodi.kr/bible/api/bible/plans/mccheyne/day?date=2027-02-29'), env)).status, 400);
  assert.equal((await worker.fetch(new Request('https://ekodi.kr/bible/api/bible/plans/unknown/today'), env)).status, 404);
  assert.equal((await worker.fetch(new Request('https://ekodi.kr/bible/api/bible/plans/mccheyne/month?year=2027&month=13'), env)).status, 400);
});

test('/bible/plan and its files are served from the Worker bundle without static assets', async () => {
  const assetEnv = { ...env, ASSETS: { async fetch() { return new Response('', { status: 404 }); } } };
  const page = await worker.fetch(new Request('https://ekodi.kr/bible/plan'), assetEnv);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('x-ekodi-bible-plan'), 'EKODI-BIBLE-READING-PLAN-001');
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /맥체인 성경읽기표/);
  for (const [path, type] of [['/bible/plan.js', /javascript/], ['/bible/plan.css', /text\/css/], ['/bible/reading-plan.js', /javascript/], ['/bible/plan-audio.js', /javascript/], ['/bible/reading-talk.js', /javascript/], ['/bible/devotion-voice-catalog.js', /javascript/]]) {
    const response = await worker.fetch(new Request('https://ekodi.kr' + path), assetEnv);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type'), type, path);
  }
  const data = await worker.fetch(new Request('https://ekodi.kr/bible/api/bible/plans/mccheyne/data'), assetEnv);
  assert.equal(data.status, 200);
  assert.equal((await data.json()).days.length, 365);
  const legacyData = await worker.fetch(new Request('https://ekodi.kr/bible/data/plans/mccheyne.json'), assetEnv);
  assert.equal(legacyData.status, 200);
});

test('generated plan bundle matches its sources', async () => {
  const { renderPlanBundle } = await import('../scripts/build-bible-plan-bundle.mjs');
  const current = fs.readFileSync(new URL('../bible/plan-bundle.generated.js', import.meta.url), 'utf8');
  assert.equal(current, renderPlanBundle(), 'run: node scripts/build-bible-plan-bundle.mjs');
});

test('bible error responses are never cacheable', async () => {
  const assetEnv = { ...env, ASSETS: { async fetch() { return new Response('', { status: 404 }); } } };
  const missing = await worker.fetch(new Request('https://ekodi.kr/bible/no-such-page'), assetEnv);
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('cache-control'), 'no-store');
});

test('plan page keeps scripture rights and no inline script or style', () => {
  const html = fs.readFileSync(new URL('../bible/plan.html', import.meta.url), 'utf8');
  assert.match(html, /개역한글판\(1961\)/);
  assert.match(html, /공식 본문/);
  assert.doesNotMatch(html, /<script>(?!<)/);
  assert.doesNotMatch(html, /style="/);
  assert.match(html, /신앙의 수준을 평가하지 않습니다/);
});

test('production manifest markers for reading-plan routes match real Worker responses', async () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../deploy/manifests/bible.worker.json', import.meta.url), 'utf8'));
  const assetEnv = { ...env, ASSETS: { async fetch() { return new Response('', { status: 404 }); } } };
  const planChecks = manifest.worker.requests.filter(r => /\/bible\/(plan|api\/bible\/plans)/.test(r.url));
  assert.ok(planChecks.length >= 4);
  for (const check of planChecks) {
    const response = await worker.fetch(new Request(check.url), assetEnv);
    assert.ok((check.statuses || [200]).includes(response.status), check.url);
    const body = await response.text();
    for (const marker of check.expect || []) assert.ok(body.includes(marker), `${check.url} missing ${marker}`);
    const headerText = [...response.headers.entries()].map(([k, v]) => `${k}: ${v}`).join('\n').toLowerCase();
    for (const marker of check.headerExpect || []) assert.ok(headerText.includes(marker.toLowerCase()), `${check.url} missing header ${marker}`);
    assert.equal(check.rollbackVerify, false, `${check.url} is new and must skip rollback verification`);
  }
});

const whole = JSON.parse(fs.readFileSync(new URL('../bible/data/plans/whole-bible.json', import.meta.url), 'utf8'));

test('every whole-Bible plan reads each of the 1,189 chapters exactly once, in order', async () => {
  const expected = BOOKS.flatMap(b => krv(b.id).chapters.map(c => `${b.id}.${c.chapter}`));
  for (const [id, days] of [['whole-3m', 90], ['whole-6m', 180], ['whole-12m', 365]]) {
    const pace = buildPace(whole, id);
    assert.equal(pace.days.length, days);
    assert.ok(pace.days.every(day => day.length >= 1), `${id} has no empty day`);
    const read = column => pace.days.flat().filter(r => r.column === column).flatMap(r => r.segments.map(s => `${s.book}.${s.chapter}`));
    assert.deepEqual([...read('ot'), ...read('nt')], expected, id);
  }
  assert.deepEqual(whole.paces.map(p => p.id), [...PACE_IDS]);
  const { renderPacePlan } = await import('../scripts/build-bible-pace-plan.mjs');
  assert.equal(fs.readFileSync(new URL('../bible/data/plans/whole-bible.json', import.meta.url), 'utf8'), renderPacePlan(), 'run: node scripts/build-bible-pace-plan.mjs');
});

test('six-month plan follows its own start date and keeps checks when the start moves', () => {
  const pace = buildPace(whole, 'whole-6m');
  const first = paceReadingsForDate(pace, '2026-12-30', '2026-12-30');
  assert.equal(first.dayNumber, 1);
  assert.deepEqual(first.readings.map(r => r.label), ['창세기 1-6', '마태복음 1-2']);
  assert.equal(paceReadingsForDate(pace, '2026-12-30', '2026-12-29').phase, 'before');
  const end = addDays('2026-12-30', 179);
  assert.equal(end, '2027-06-27');
  assert.equal(paceReadingsForDate(pace, '2026-12-30', end).readings.at(-1).label, '요한계시록 21-22');
  assert.equal(paceReadingsForDate(pace, '2026-12-30', addDays(end, 1)).phase, 'after');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  const done = ['1|ot', '1|nt', '999|ot'];
  assert.equal(paceProgress(pace, done).completed, 2);
  assert.deepEqual(paceMissed(pace, '2027-01-01', done, '2027-01-03').map(r => `${r.date} ${r.key}`), ['2027-01-02 2|ot', '2027-01-02 2|nt']);
  assert.deepEqual(paceMissed(pace, '2027-01-05', done, '2027-01-03'), []);
});

test('plan page offers the whole-Bible paces and the read-aloud controls', () => {
  const html = fs.readFileSync(new URL('../bible/plan.html', import.meta.url), 'utf8');
  for (const id of [...PACE_IDS, 'one-year', 'two-year']) assert.ok(html.includes(`value="${id}"`), id);
  const script = fs.readFileSync(new URL('../bible/plan.js', import.meta.url), 'utf8');
  for (const [, id] of script.matchAll(/\$\('([A-Za-z]+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
});

test('one release never mixes with cached files of another', async () => {
  const get = path => worker.fetch(new Request(`https://ekodi.kr${path}`), env);
  const page = await get('/bible/plan');
  const html = await page.text();
  const [, version] = html.match(/src="\/bible\/plan\.js\?v=([0-9a-f]{10})"/);
  assert.ok(html.includes(`href="/bible/plan.css?v=${version}"`));
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  const script = await get(`/bible/plan.js?v=${version}`);
  assert.equal(script.headers.get('cache-control'), 'public, max-age=86400');
  const imports = [...(await script.text()).matchAll(/^import .* from '([^']+)'/gm)].map(m => m[1]);
  assert.equal(imports.length, 3);
  for (const path of imports) assert.ok(path.endsWith(`?v=${version}`), path);
  // 버전이 없거나 다른 배포의 주소는 저장되지 않는다.
  assert.equal((await get('/bible/reading-talk.js')).headers.get('cache-control'), 'no-cache');
  assert.equal((await get('/bible/plan.js?v=0000000000')).headers.get('cache-control'), 'no-cache');
});
