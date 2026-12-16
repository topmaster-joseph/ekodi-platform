import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inventory, readRegistry, renderDoc, describeKst } from '../scripts/scheduled-jobs-inventory.mjs';

const registry = readRegistry();

test('every scheduled job in the repository is recorded in the registry (EKODI-SCHED-REGISTRY-001)', () => {
  const found = new Set(inventory().map(j => j.id));
  const recorded = new Set(registry.jobs.map(j => j.id));
  const missing = [...found].filter(id => !recorded.has(id));
  const stale = [...recorded].filter(id => !found.has(id));
  assert.deepEqual(missing, [], '새 예약작업이 config/scheduled-jobs-registry.json에 없습니다: 목적·이유를 적어 추가하세요');
  assert.deepEqual(stale, [], '레지스트리에 사라진 예약작업이 남아 있습니다: 삭제하거나 변경된 크론으로 고치세요');
});

test('each scheduled job states its purpose, reason and decision date', () => {
  for (const j of registry.jobs) {
    for (const k of ['purpose', 'reason', 'decided']) assert.ok(String(j[k] || '').trim(), `${j.id}: ${k} 누락`);
  }
});

test('the human-readable schedule document is regenerated from the registry', () => {
  const doc = readFileSync(new URL('../docs/EKODI-SCHEDULED-JOBS.md', import.meta.url), 'utf8');
  assert.equal(doc, renderDoc(registry), 'node scripts/scheduled-jobs-inventory.mjs --write-doc 를 실행하세요');
});

test('UTC cron is translated to Korea time correctly', () => {
  assert.equal(describeKst('17 0-5 * * *'), '매일 09:17, 10:17, 11:17, 12:17, 13:17, 14:17');
  assert.equal(describeKst('23 20 * * 0'), '매주 월요일 05:23');
  assert.equal(describeKst('*/10 * * * *'), '10분마다');
  assert.equal(describeKst('20 0 1 * *'), '매월 1일 09:20');
});
