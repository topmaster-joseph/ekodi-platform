// SCHED-PHASE-001
//
// 측정 2026-12-06. GitHub Actions API 할당량(설치당 시간 5,000)이 하루에 세 번
// 바닥났다(회복 09:13 / 10:25 / 11:26 UTC). 그때마다 상태 기록·overlap-guard·
// 자동 병합이 함께 넘어졌고, 복구 PR 67건이 주차돼 있었다.
//
// 원인의 한 축은 위상이었다. 매시 도는 작업 18개 중 6개가 같은 :17 분에
// 동시에 깨어났다(:23 에 3개, :7 과 :37 에 각 2개).
//
// 이미 있는 scripts/schedule-governor.mjs 는 할당량 압력을 읽어 작업 주기를
// 자동으로 늦추고 되돌린다. 좋은 장치다. 다만 사다리의 모든 단계가 분은 그대로
// 두고 시간 간격만 늘린다.
//
//   '17 * * * *'  ->  '17 */2 * * *'  ->  '17 */4 * * *'
//
// 즉 거버너는 '빈도' 를 관리하고, '위상' 은 아무도 관리하지 않았다. 이 시험이
// 그 빈자리를 지킨다 — 한 번 퍼뜨린 것이 조용히 다시 뭉치지 않게.
//
// 톱니(ratchet)다. 지금 상태를 천장으로 박아 두고, 나빠지는 쪽만 막는다.
// 좋아지면 이 숫자를 내리면 된다 — 올리려면 이유를 적어야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { inventory, minutesFired, hourlyMinuteLoad } from '../scripts/scheduled-jobs-inventory.mjs';

// 2026-12-06 분산 후의 실측 천장. 이 3개는 모두 거버너가 직접 관리하는
// */15 감시자이고, :00·:15·:30·:45 에서 겹친다. 분산 전 최대는 6이었다.
const MAX_GHA_PER_MINUTE = 3;
// 2026-12-06 실측. 매시 도는 GitHub Actions 작업 수.
const GHA_HOURLY_JOB_COUNT = 18;

const ghaHourlyJobs = () => inventory().filter(j => j.platform === 'GitHub Actions' && minutesFired(j.cron).length > 0);

// ── 깨어나는 분 계산의 경계 ──────────────────────────────────────────

test('매시 도는 크론의 분을 정확히 읽는다', () => {
  assert.deepEqual(minutesFired('17 * * * *'), [17]);
  assert.deepEqual(minutesFired('11,41 * * * *'), [11, 41]);
  assert.deepEqual(minutesFired('*/15 * * * *'), [0, 15, 30, 45]);
  assert.deepEqual(minutesFired('*/20 * * * *'), [0, 20, 40]);
  assert.equal(minutesFired('* * * * *').length, 60);
});

test('매시가 아닌 크론은 시간당 부하로 세지 않는다', () => {
  // 하루 한 번 도는 작업은 같은 분이어도 동시 기상이 아니다.
  for (const cron of ['17 */4 * * *', '45 23 * * *', '53 14 * * *', '17 0-5 * * *', '30 18 * * *']) {
    assert.deepEqual(minutesFired(cron), [], cron);
  }
});

test('읽을 수 없는 크론은 조용히 0으로 떨어진다', () => {
  for (const cron of [null, undefined, '', '   ', 'abc', '17', '17 *', '17 * * *', {}, [], 0, true,
                      '*/0 * * * *', '*/-5 * * * *', '*/abc * * * *', '99 * * * *', '-1 * * * *', '17;drop * * * *',
                      '1e1 * * * *', '0x10 * * * *', '17.0 * * * *', '17-20 * * * *', ' 17 * * * *'.replace(' ', '+')]) {
    assert.deepEqual(minutesFired(cron), [], JSON.stringify(cron));
  }
});

test('같은 분이 두 번 적혀도 한 번으로 센다', () => {
  assert.deepEqual(minutesFired('17,17,5 * * * *'), [5, 17]);
});

// ── 분당 부하 집계 ──────────────────────────────────────────────────

test('분마다 몇 개가 깨어나는지 많은 순으로 돌려준다', () => {
  const load = hourlyMinuteLoad([
    { source: 'c.yml', cron: '5 * * * *' },
    { source: 'a.yml', cron: '17 * * * *' },
    { source: 'b.yml', cron: '17 * * * *' },
    { source: 'd.yml', cron: '45 23 * * *' },
  ]);
  assert.equal(load[0].minute, 17);
  assert.equal(load[0].count, 2);
  assert.deepEqual(load[0].sources, ['a.yml', 'b.yml']);
  assert.ok(!load.some(r => r.sources.includes('d.yml')), '매시가 아닌 작업이 섞였다');
});

test('빈 입력과 엉뚱한 입력에도 무너지지 않는다', () => {
  for (const jobs of [[], null, undefined, 'jobs', {}, [null], [{}], [{ cron: 'abc' }]]) {
    assert.deepEqual(hourlyMinuteLoad(jobs), [], JSON.stringify(jobs));
  }
});

// ── 톱니: 다시 뭉치면 여기서 걸린다 ────────────────────────────────

test('매시 작업이 한 분에 천장보다 많이 몰리지 않는다', () => {
  const load = hourlyMinuteLoad(ghaHourlyJobs());
  const observed = load.length ? load[0].count : 0;
  // 톱니의 핵심: 천장은 실측과 '같아야' 한다. 올리면 실측이 따라오지 않아 걸리고,
  // 퍼뜨려 실측이 내려가면 천장도 내리라고 걸린다. 조사가 비어도 0 != 3 으로 걸린다.
  assert.equal(observed, MAX_GHA_PER_MINUTE,
    `실측 최대 ${observed}개/분이 기록된 천장 ${MAX_GHA_PER_MINUTE}과 다르다. ` +
    '나빠졌으면 분을 퍼뜨리고, 좋아졌으면 천장을 그 값으로 내려 기록할 것.');
  const over = load.filter(r => r.count > MAX_GHA_PER_MINUTE);
  assert.deepEqual(over.map(r => `:${String(r.minute).padStart(2, '0')} ${r.count}개 — ${r.sources.join(', ')}`), [],
    `같은 분에 ${MAX_GHA_PER_MINUTE}개를 넘는 매시 작업이 몰렸다. GitHub Actions API 할당량은 설치 전체가 ` +
    '시간당 5,000회를 나눠 쓰므로, 동시 기상은 그 자리에서 한꺼번에 소진된다. ' +
    'cron 의 분을 옮겨 퍼뜨리고 config/scheduled-jobs-registry.json 도 함께 갱신할 것.');
});

test('천장에 닿은 분은 거버너가 관리하는 작업들이다', () => {
  // 천장이 우연이 아니라 설명되는 상태임을 고정한다. 관리되지 않는 작업이
  // 그 자리에 끼어들면, 늦출 수단이 없는 쏠림이 된다.
  const policy = JSON.parse(readFileSync(new URL('../config/schedule-governor-policy.json', import.meta.url), 'utf8'));
  const governed = new Set(policy.ladders.map(l => l.source.split('/').pop()));
  for (const row of hourlyMinuteLoad(ghaHourlyJobs()).filter(r => r.count >= MAX_GHA_PER_MINUTE)) {
    const unmanaged = row.sources.map(s => s.split('/').pop()).filter(n => !governed.has(n));
    assert.deepEqual(unmanaged, [],
      `:${row.minute} 가 천장까지 찼는데 거버너 관할 밖 작업이 있다: ${unmanaged.join(', ')}`);
  }
});

test('분산해 둔 작업들이 제 분에 그대로 있다', () => {
  // 2026-12-06 에 옮긴 6건의 회귀 못.
  const expected = {
    'cgma-board-health-watch.yml': 3,
    'device-agent-production-verification.yml': 20,
    'education-release-continuity.yml': 27,
    'reconcile-ekodi-church-homepage.yml': 33,
    'reconcile-independent-board-release.yml': 47,
    'monitor.yml': 51,
  };
  const bySource = new Map(ghaHourlyJobs().map(j => [j.source.split('/').pop(), minutesFired(j.cron)]));
  for (const [file, minute] of Object.entries(expected)) {
    assert.deepEqual(bySource.get(file), [minute], `${file} 가 :${minute} 에서 벗어났다`);
  }
});

test('전수조사가 실제로 작업을 찾아낸다', () => {
  // 조사가 깨져 빈 목록을 돌려주면, 위의 모든 대조가 '몰림 0건' 으로 조용히
  // 통과한다. 그 조용한 통과가 이 시험의 가장 위험한 실패 방식이다.
  // 천장과 같은 방식으로 '기록된 사실' 로 둔다. 조사가 조용히 일부만 찾아내도,
  // 작업이 늘거나 줄어도 여기서 눈에 띈다 — 숫자를 고치며 이유를 보게 된다.
  const jobs = ghaHourlyJobs();
  assert.equal(jobs.length, GHA_HOURLY_JOB_COUNT,
    `매시 도는 GitHub Actions 작업이 ${jobs.length}개다(기록: ${GHA_HOURLY_JOB_COUNT}). ` +
    '작업을 더했거나 뺐으면 이 숫자를 고치고, 그런 적이 없다면 전수조사가 깨진 것이다.');
  assert.ok(hourlyMinuteLoad(jobs).length >= 10, '분당 부하 집계가 비정상적으로 적다');
});
