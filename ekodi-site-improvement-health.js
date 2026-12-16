// 개선 고리의 건강 상태 — 조용히 멈춘 것을 보이게 한다 (EKODI-IMPROVEMENT-HEALTH-001)
//
// 2026-12-12 측정: 저장소 전체 PR 을 뒤져도 매일 개선 고리가 만든 PR 이 하나도
// 없었습니다. 운영 실행 스위치는 켜져 있고(AI_TASK_EXECUTION_ENABLED="true"),
// 워커는 매시 5분에 돌고, 작업 할당기도 돕니다. 그런데 산출물이 없습니다.
//
// 코드를 보면 영구히 멈출 수 있는 자리가 있습니다. 지난 작업이 아직 끝나지 않은
// 상태로 남아 있으면 그날 이후 매일 previous_site_still_active 로 아무것도 하지
// 않습니다. 한 번 걸리면 스스로 풀리지 않습니다.
//
// 가장 나쁜 점은 그 멈춤이 '실패' 로도 보이지 않는다는 것입니다. 매시간 조용히
// '안 했다' 를 돌려줄 뿐이어서, 아무도 모르는 채로 몇 주가 지날 수 있습니다.
//
// 이 모듈은 고치지 않습니다. 보이게만 합니다 — 무엇이 어디서 멈췄는지 사람이
// 읽을 수 있는 말로. 보이지 않는 고장은 고쳐지지 않습니다.

import { UNRESOLVED_RUN_STATES } from './ekodi-site-improvement-scheduler.js';

export const IMPROVEMENT_HEALTH_CONTRACT = 'ekodi.site-improvement.health.v1';

/** 이만큼 지나도 끝나지 않은 작업은 멈춘 것으로 본다. */
export const STALE_RUN_HOURS = 24;
/** 이만큼 성공이 없으면 고리가 돌지 않는 것으로 본다. */
export const SILENT_DAYS = 3;

const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const HOUR_MS = 3600000;
const DAY_MS = 86400000;

function ageHours(iso, now) {
  const t = Date.parse(clean(iso, 60) || '');
  if (!Number.isFinite(t)) return null;
  return Math.max(0, (now - t) / HOUR_MS);
}

function ageDays(iso, now) {
  const hours = ageHours(iso, now);
  return hours === null ? null : Math.floor(hours / 24);
}

/**
 * 고리의 상태를 사람이 읽을 수 있는 진단으로 바꾼다.
 *
 * 순수 함수다 — 저장소를 읽지 않으므로 시험에서 어떤 상황이든 만들어 먹일 수 있다.
 * 조용한 멈춤을 잡아내는 판단이 시험되지 않으면, 그 판단도 조용히 틀릴 수 있다.
 */
export function diagnoseImprovementLoop({ state = null, runs = [], now = Date.now() } = {}) {
  const at = now instanceof Date ? now.getTime() : Number(now) || Date.now();
  const list = (Array.isArray(runs) ? runs : []).filter(r => r && typeof r === 'object');

  // 아직 끝나지 않은 작업. 하나라도 지난 날짜에 남아 있으면 새 사이트를 집지 않는다.
  const unresolved = list
    .filter(r => UNRESOLVED_RUN_STATES.includes(clean(r.state, 40)))
    .sort((a, b) => clean(a.run_day, 20).localeCompare(clean(b.run_day, 20)));
  const oldest = unresolved[0] || null;

  const lastCompletedAt = clean(state?.last_completed_at, 60) || null;
  const lastEvaluatedAt = clean(state?.last_evaluated_at, 60) || null;
  const daysSinceCompleted = ageDays(lastCompletedAt, at);
  const hoursSinceEvaluated = ageHours(lastEvaluatedAt, at);
  const stuckHours = oldest ? ageHours(oldest.updated_at || oldest.evaluated_at, at) : null;

  const blocked = Boolean(oldest) && (stuckHours === null || stuckHours >= STALE_RUN_HOURS);
  // 한 번도 끝낸 적이 없는 것과 오래 끝내지 못한 것은 다른 사실이다.
  const neverCompleted = !lastCompletedAt;
  const silent = neverCompleted || (daysSinceCompleted !== null && daysSinceCompleted >= SILENT_DAYS);

  let severity = 'ok';
  let reason = 'running';
  let line = '개선 고리가 정상으로 보입니다.';

  if (blocked) {
    severity = 'blocked';
    reason = 'previous_site_still_active';
    line = '개선 고리가 멈춰 있습니다 — ' + clean(oldest.run_day, 20) + ' 의 '
      + (clean(oldest.site_name, 120) || clean(oldest.site_id, 120) || '어느 사이트')
      + ' 작업이 ' + clean(oldest.state, 40) + ' 상태로 남아'
      + (stuckHours === null ? '' : ' 약 ' + Math.floor(stuckHours) + '시간째')
      + ' 다음 사이트를 집지 못합니다. 스스로 풀리지 않습니다.';
  } else if (silent) {
    severity = 'silent';
    reason = neverCompleted ? 'never_completed' : 'no_recent_completion';
    line = neverCompleted
      ? '개선 고리가 한 번도 작업을 끝낸 적이 없습니다. 어느 관문에서 멈추는지 확인이 필요합니다.'
      : '개선 고리가 ' + daysSinceCompleted + '일째 아무 작업도 끝내지 못했습니다.';
  } else if (hoursSinceEvaluated !== null && hoursSinceEvaluated >= STALE_RUN_HOURS) {
    // 평가 자체가 멈췄다면 예약이 돌지 않는 것이다 — 멈춤과는 다른 고장이다.
    severity = 'silent';
    reason = 'not_evaluated_recently';
    line = '개선 고리가 ' + Math.floor(hoursSinceEvaluated) + '시간째 평가조차 하지 않았습니다. 예약 실행을 확인해야 합니다.';
  }

  // 마지막 실패 이유는 그대로 보여준다. 짐작한 말로 바꾸지 않는다.
  const lastError = list
    .filter(r => clean(r.error, 400))
    .sort((a, b) => clean(b.updated_at, 60).localeCompare(clean(a.updated_at, 60)))[0] || null;

  return Object.freeze({
    contract: IMPROVEMENT_HEALTH_CONTRACT,
    severity,
    reason,
    line,
    lastCompletedAt,
    lastEvaluatedAt,
    daysSinceCompleted,
    unresolvedCount: unresolved.length,
    blockingRun: oldest ? Object.freeze({
      runDay: clean(oldest.run_day, 20),
      siteId: clean(oldest.site_id, 120),
      siteName: clean(oldest.site_name, 180),
      state: clean(oldest.state, 40),
      stuckHours: stuckHours === null ? null : Math.floor(stuckHours),
      attempts: Number(oldest.attempts || 0),
    }) : null,
    lastError: lastError ? Object.freeze({
      runDay: clean(lastError.run_day, 20),
      siteId: clean(lastError.site_id, 120),
      error: clean(lastError.error, 400),
    }) : null,
  });
}

/**
 * 저장소에서 고리의 상태를 읽는다. 읽을 수 없으면 '정상' 이라고 하지 않는다 —
 * 읽지 못한 것과 괜찮은 것은 다른 사실이고, 혼동하면 조용한 고장이 평온으로 읽힌다.
 */
export async function readImprovementLoopHealth(env = {}, { now = Date.now(), limit = 30 } = {}) {
  const db = env?.DB?.prepare ? env.DB : null;
  const unavailable = reason => Object.freeze({
    contract: IMPROVEMENT_HEALTH_CONTRACT, available: false, reason,
    severity: 'unknown', line: '개선 고리 상태를 읽을 수 없습니다(' + reason + '). 상태가 좋다는 뜻이 아닙니다.',
  });
  if (!db) return unavailable('improvement_store_unavailable');
  const take = Math.min(Math.max(Number.isFinite(Number(limit)) ? Math.trunc(Number(limit)) : 30, 1), 100);
  try {
    const [stateRow, runRows] = await Promise.all([
      db.prepare("SELECT * FROM ekodi_site_improvement_state WHERE id='singleton'").first(),
      db.prepare('SELECT * FROM ekodi_site_improvement_runs ORDER BY run_day DESC LIMIT ?').bind(take).all(),
    ]);
    const runs = Array.isArray(runRows?.results) ? runRows.results : [];
    return Object.freeze({
      ...diagnoseImprovementLoop({ state: stateRow || null, runs, now }),
      available: true,
      runsInspected: runs.length,
    });
  } catch (error) {
    return unavailable('improvement_health_read_failed');
  }
}
