// Guard against "time-bomb" tests: a test that stores a fixed calendar date in a variable named as
// the future (next, upcoming, tomorrow, future...) passes only until that date arrives, then fails on
// main and blocks every PR's required `test` check. This happened on 2026-12-15
// (test/mission-church-sharing-rsvp-8305.test.mjs). Compute such dates relative to now instead, e.g.
//   const FUTURE_DATE = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
// Fixed dates are still fine when the code under test is given an explicit reference date.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const FUTURE_NAMED_FIXED_DATE =
  /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*['"`](20\d{2}-\d{2}-\d{2})/g;
const FUTURE_NAME = /(future|upcoming|tomorrow|^next|next(?:date|day|week|month|meeting|event)|coming)/i;

export function findFutureNamedFixedDates(source) {
  const hits = [];
  for (const m of source.matchAll(FUTURE_NAMED_FIXED_DATE)) {
    if (FUTURE_NAME.test(m[1])) hits.push({ name: m[1], date: m[2] });
  }
  return hits;
}

test('the guard recognizes the 2026-12-15 time bomb and ignores relative or neutral dates', () => {
  assert.deepEqual(findFutureNamedFixedDates("const next='2026-12-15';"), [{ name: 'next', date: '2026-12-15' }]);
  assert.equal(findFutureNamedFixedDates("let upcomingMeeting = \"2027-01-03\";").length, 1);
  assert.equal(findFutureNamedFixedDates("const today='2026-12-15';").length, 0);
  assert.equal(findFutureNamedFixedDates("const createdAt='2026-11-05';").length, 0);
  assert.equal(findFutureNamedFixedDates('const next=new Date(Date.now()+864e5).toISOString().slice(0,10);').length, 0);
});

test('no test stores a fixed calendar date in a future-named variable', () => {
  const dir = new URL('./', import.meta.url);
  const offenders = [];
  for (const file of readdirSync(dir).filter(f => f.endsWith('.test.mjs') && f !== 'test-date-timebomb-guard.test.mjs')) {
    for (const hit of findFutureNamedFixedDates(readFileSync(new URL(file, dir), 'utf8'))) {
      offenders.push(`${file}: ${hit.name} = '${hit.date}'`);
    }
  }
  assert.deepEqual(offenders, [], 'Use a date relative to now for future dates:\n' + offenders.join('\n'));
});
