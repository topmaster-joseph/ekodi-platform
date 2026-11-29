import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { commonScriptureMonthView } from '../common-scripture-control.js';

const admin = fs.readFileSync(new URL('../common-scripture-admin.js', import.meta.url), 'utf8');

function db(rows) {
  return { prepare: sql => ({ bind: () => ({ all: async () => ({ results: /devotion_activity_overrides/.test(sql) ? rows : [] }) }) }) };
}

test('month view lists poem and song titles per day (curated, then editorial override wins)', async () => {
  const plain = await commonScriptureMonthView({ DB: db([]) }, '2026-12');
  assert.equal(plain.days[24].poemTitle, '가장 긴 밤의 선물');
  assert.equal(plain.days[24].songTitle, '먼저 사랑하신 주');
  assert.ok(plain.days.every(day => day.poemTitle && day.songTitle));
  const edited = await commonScriptureMonthView({ DB: db([{ date: '2026-12-25', status: 'draft', poem_title: '성탄의 빛', song_title: null }]) }, '2026-12');
  assert.equal(edited.days[24].poemTitle, '성탄의 빛');
  assert.equal(edited.days[24].songTitle, '');
  assert.equal(edited.days[24].activity, 'override-draft');
});

test('admin console manages poem and song through the shared devotion editor API', () => {
  assert.match(admin, /<th>묵상 시<\/th><th>묵상 노래<\/th>/);
  assert.match(admin, /data-cs-edit="\$\{esc\(day\.date\)\}">시·노래 편집/);
  assert.match(admin, /const DEVOTION_API=new URL\('\/bible\/api\/bible\/devotion',API\)\.href;/);
  assert.match(admin, /method:'PUT'/);
  assert.match(admin, /expectedRevision:Number\(data\.admin\.revision\|\|0\)/);
  assert.match(admin, /activities=\{\.\.\.a,poem:/);
  assert.match(admin, /data-cs-save="draft"/);
  assert.match(admin, /data-cs-save="published"/);
  assert.match(admin, /revision_conflict/);
});
