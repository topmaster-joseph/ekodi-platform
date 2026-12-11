// 개선 고리의 조용한 멈춤을 보이게 하는 판단의 경계 (EKODI-IMPROVEMENT-HEALTH-001)
//
// 2026-12-12: 저장소 전체 PR 을 뒤져도 매일 개선 고리가 만든 PR 이 하나도 없었다.
// 실행 스위치는 켜져 있고 워커도 돈다. 그런데 산출물이 없다 — 그리고 그 사실이
// 어디에도 보이지 않았다.
//
// 이 판단이 틀리면 조용한 멈춤이 계속 조용하다. 그래서 상황을 손으로 만들어 먹인다.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  diagnoseImprovementLoop, readImprovementLoopHealth,
  IMPROVEMENT_HEALTH_CONTRACT, STALE_RUN_HOURS, SILENT_DAYS,
} from '../ekodi-site-improvement-health.js';
import { UNRESOLVED_RUN_STATES } from '../ekodi-site-improvement-scheduler.js';

const NOW = Date.parse('2026-12-12T03:00:00.000Z');
const hoursAgo = h => new Date(NOW - h * 3600000).toISOString();
const daysAgo = d => new Date(NOW - d * 86400000).toISOString();

const healthy = (over = {}) => diagnoseImprovementLoop({
  state: { last_completed_at: hoursAgo(5), last_evaluated_at: hoursAgo(1) },
  runs: [{ run_day: '2026-12-12', site_id: 'bbqcg', state: 'completed', updated_at: hoursAgo(5) }],
  now: NOW,
  ...over,
});

test('정상일 때는 정상이라고 한다', () => {
  const out = healthy();
  assert.equal(out.contract, IMPROVEMENT_HEALTH_CONTRACT);
  assert.equal(out.severity, 'ok');
  assert.equal(out.reason, 'running');
  assert.equal(out.blockingRun, null);
});

test('끝나지 않은 지난 작업이 남아 있으면 멈춤으로 본다', () => {
  // 이것이 previous_site_still_active 다 — 스스로 풀리지 않는다.
  for (const state of UNRESOLVED_RUN_STATES) {
    const out = diagnoseImprovementLoop({
      state: { last_completed_at: hoursAgo(5), last_evaluated_at: hoursAgo(1) },
      runs: [{ run_day: '2026-12-05', site_id: 'pizzamaru', site_name: '피자마루 목포대점', state, updated_at: daysAgo(7), attempts: 1 }],
      now: NOW,
    });
    assert.equal(out.severity, 'blocked', state);
    assert.equal(out.reason, 'previous_site_still_active', state);
    assert.equal(out.blockingRun.state, state);
    assert.equal(out.blockingRun.siteName, '피자마루 목포대점');
    assert.ok(out.blockingRun.stuckHours >= 24 * 7 - 1, state);
    // 사람이 읽을 수 있는 말로 어디서 멈췄는지 말한다.
    assert.match(out.line, /피자마루 목포대점/, state);
    assert.match(out.line, /2026-12-05/, state);
    assert.match(out.line, /스스로 풀리지 않습니다/, state);
  }
});

test('끝난 상태는 멈춤으로 보지 않는다', () => {
  for (const state of ['completed', 'failed', 'blocked', 'skipped']) {
    const out = diagnoseImprovementLoop({
      state: { last_completed_at: hoursAgo(5), last_evaluated_at: hoursAgo(1) },
      runs: [{ run_day: '2026-12-05', site_id: 'x', state, updated_at: daysAgo(7) }],
      now: NOW,
    });
    assert.notEqual(out.severity, 'blocked', state + ' 를 멈춤으로 봤다');
  }
});

test('방금 시작한 작업은 아직 멈춘 것이 아니다', () => {
  // 돌고 있는 작업을 멈춤이라 하면 매번 경고가 떠서 진짜 멈춤이 묻힌다.
  const out = diagnoseImprovementLoop({
    state: { last_completed_at: hoursAgo(30), last_evaluated_at: hoursAgo(1) },
    runs: [{ run_day: '2026-12-12', site_id: 'x', state: 'running', updated_at: hoursAgo(1) }],
    now: NOW,
  });
  assert.notEqual(out.severity, 'blocked');
  // 경계를 넘기면 멈춤이다.
  const over = diagnoseImprovementLoop({
    state: { last_completed_at: hoursAgo(30), last_evaluated_at: hoursAgo(1) },
    runs: [{ run_day: '2026-12-11', site_id: 'x', state: 'running', updated_at: hoursAgo(STALE_RUN_HOURS + 1) }],
    now: NOW,
  });
  assert.equal(over.severity, 'blocked');
});

test('한 번도 끝낸 적이 없는 것과 오래 끝내지 못한 것을 구분한다', () => {
  const never = diagnoseImprovementLoop({
    state: { last_completed_at: '', last_evaluated_at: hoursAgo(1) }, runs: [], now: NOW,
  });
  assert.equal(never.severity, 'silent');
  assert.equal(never.reason, 'never_completed');
  assert.match(never.line, /한 번도/);

  const stale = diagnoseImprovementLoop({
    state: { last_completed_at: daysAgo(SILENT_DAYS + 2), last_evaluated_at: hoursAgo(1) }, runs: [], now: NOW,
  });
  assert.equal(stale.severity, 'silent');
  assert.equal(stale.reason, 'no_recent_completion');
  assert.equal(stale.daysSinceCompleted, SILENT_DAYS + 2);
});

test('평가조차 멈췄으면 그것은 다른 고장이다', () => {
  // 예약 실행 자체가 돌지 않는 경우다. '멈춤' 과 섞어 버리면 엉뚱한 곳을 고친다.
  const out = diagnoseImprovementLoop({
    state: { last_completed_at: hoursAgo(5), last_evaluated_at: hoursAgo(STALE_RUN_HOURS + 2) },
    runs: [], now: NOW,
  });
  assert.equal(out.severity, 'silent');
  assert.equal(out.reason, 'not_evaluated_recently');
  assert.match(out.line, /예약 실행/);
});

test('멈춤이 조용함보다 먼저다', () => {
  // 둘 다 해당할 때 '오래 못 끝냈다' 만 보여주면 원인을 못 찾는다.
  const out = diagnoseImprovementLoop({
    state: { last_completed_at: daysAgo(10), last_evaluated_at: hoursAgo(1) },
    runs: [{ run_day: '2026-12-02', site_id: 'x', state: 'claimed', updated_at: daysAgo(10) }],
    now: NOW,
  });
  assert.equal(out.severity, 'blocked');
  assert.equal(out.reason, 'previous_site_still_active');
});

test('마지막 오류를 짐작한 말로 바꾸지 않고 그대로 보여준다', () => {
  const out = diagnoseImprovementLoop({
    state: { last_completed_at: hoursAgo(5), last_evaluated_at: hoursAgo(1) },
    runs: [
      { run_day: '2026-12-10', site_id: 'a', state: 'failed', error: '오래된 오류', updated_at: daysAgo(2) },
      { run_day: '2026-12-11', site_id: 'b', state: 'failed', error: 'branch_allocator_403', updated_at: hoursAgo(10) },
    ],
    now: NOW,
  });
  assert.equal(out.lastError.error, 'branch_allocator_403', '가장 최근 오류가 아니다');
  assert.equal(out.lastError.siteId, 'b');
});

// 스케줄러가 쓰는 '아직 끝나지 않은' 상태들. 검사 대상에서 끌어오면 목록이
// 줄어도 진단과 시험이 함께 줄어 아무것도 증명하지 못한다(변이 시험이 드러냈다).
// 이 목록이 줄면 그만큼의 멈춤을 놓치게 되므로, 여기에 독립적으로 적어 둔다.
const RECORDED_UNRESOLVED_STATES = Object.freeze([
  'claimed', 'queued', 'running', 'cloud_dispatched', 'pr_open', 'deployment_verifying',
]);

test('막는 상태 목록이 기록과 일치한다', () => {
  assert.deepEqual([...UNRESOLVED_RUN_STATES].sort(), [...RECORDED_UNRESOLVED_STATES].sort(),
    '스케줄러의 막는 상태 목록이 바뀌었다 — 줄었다면 그만큼의 멈춤을 놓친다');
});

test('막는 상태 목록은 스케줄러에서 끌어온다', () => {
  // 베껴 적으면 스케줄러가 상태를 하나 늘릴 때 진단이 조용히 어긋난다.
  const src = diagnoseImprovementLoop({
    state: { last_completed_at: hoursAgo(5), last_evaluated_at: hoursAgo(1) },
    runs: RECORDED_UNRESOLVED_STATES.map((state, i) => ({ run_day: '2026-12-0' + i, site_id: 's' + i, state, updated_at: daysAgo(5) })),
    now: NOW,
  });
  assert.equal(src.unresolvedCount, RECORDED_UNRESOLVED_STATES.length, '막는 상태를 하나라도 놓쳤다');
});

test('이상한 값에 터지지 않는다', () => {
  for (const runs of [null, undefined, 'x', 42, [null, 'x', 42, {}]]) {
    assert.doesNotThrow(() => diagnoseImprovementLoop({ state: null, runs, now: NOW }), JSON.stringify(runs));
  }
  for (const iso of ['', '   ', 'not-a-date', null]) {
    const out = diagnoseImprovementLoop({ state: { last_completed_at: iso, last_evaluated_at: iso }, runs: [], now: NOW });
    assert.ok(out.severity, JSON.stringify(iso));
  }
});

// ── 저장소를 읽을 수 없을 때 ──────────────────────────────────────

test('읽을 수 없으면 정상이라고 하지 않는다', async () => {
  const none = await readImprovementLoopHealth({});
  assert.equal(none.available, false);
  assert.equal(none.severity, 'unknown', '읽지 못했는데 정상으로 보였다');
  assert.match(none.line, /상태가 좋다는 뜻이 아닙니다/);

  const broken = await readImprovementLoopHealth({
    DB: { prepare: () => ({ first: async () => { throw new Error('d1 거부'); }, bind: () => ({ all: async () => { throw new Error('d1 거부'); } }) }) },
  });
  assert.equal(broken.available, false);
  assert.equal(broken.reason, 'improvement_health_read_failed');
  assert.equal(broken.severity, 'unknown');
});

test('읽어낸 것으로 진단한다', async () => {
  const db = {
    prepare(sql) {
      return {
        async first() {
          assert.match(sql, /ekodi_site_improvement_state/);
          return { last_completed_at: daysAgo(9), last_evaluated_at: hoursAgo(1) };
        },
        bind(limit) {
          assert.ok(Number.isInteger(limit) && limit > 0, 'LIMIT 이 정수가 아니다');
          return {
            async all() {
              assert.match(sql, /ORDER BY run_day DESC/);
              return { results: [{ run_day: '2026-12-03', site_id: 'bbqcg', site_name: 'BBQ', state: 'claimed', updated_at: daysAgo(9), attempts: 1 }] };
            },
          };
        },
      };
    },
  };
  const out = await readImprovementLoopHealth({ DB: db }, { now: NOW });
  assert.equal(out.available, true);
  assert.equal(out.severity, 'blocked');
  assert.equal(out.blockingRun.siteId, 'bbqcg');
  assert.equal(out.runsInspected, 1);
});
