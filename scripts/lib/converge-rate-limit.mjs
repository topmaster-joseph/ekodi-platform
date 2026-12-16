// CONVERGE-RATE-DEFER-001
//
// 측정 2026-12-06. 열린 복구 PR 67건 중 상위 8건을 조사하니 전부 `converge` 가
// 실패해 있었고, 그 실패는 모두 같은 것이었다(#11114 converge 작업 로그):
//
//   [EKODI GitHub] {"status":403,"classification":"primary_rate_limit",
//                   "resource":"core","remaining":0,"limit":5000,"resetAt":...}
//   Error: [EKODI][ORCH-AUTO-MERGE] PR lookup failed 403
//
// 같은 PR 의 게이트·계약·시험은 전부 통과해 있었다. 내용은 멀쩡한데 자동 병합이
// 할당량 때문에 죽고, 그 죽음이 '실패' 로 기록돼 머리당 재시도 예산(8회)까지
// 태운다. 막힌 PR 이 많을수록 재시도가 늘고, 재시도가 남은 할당량을 먹어 더
// 막힌다 — 혼잡이 스스로를 키우는 고리다.
//
// 이 저장소는 이미 같은 원칙을 합의해 두었다. scripts/github-status-transient.sh
// (EKODI-STATUS-RATE-WAIT-001, 2026-11-12)의 규칙을 그대로 가져온다.
//
//   · 응답이 스스로 "언제 오라" 고 말할 때만 기다린다(retry-after 또는
//     x-ratelimit-reset). 헤더가 없으면 기다리지 않는다 — 지연을 추측하면
//     명확한 거부가 조용한 정체로 바뀐다.
//   · 기다림은 상한 안에서 한 번뿐이다.
//   · 권한 403 은 어떤 경우에도 기다리지 않는다. 할당량 거부가 아니다.
//
// 여기에 하나를 더한다. GET /rate_limit 은 할당량을 쓰지 않는다(2026-12-06 실측:
// 연속 3회 호출에도 remaining 14801 → 14801, 차이 0). 그래서 시작 전에 공짜로
// 물어보고, 쓸 수 없으면 한 번도 부르지 않고 물러난다. 비싸게 실패하는 대신
// 공짜로 물러나는 것 — 고리를 끊는 자리는 거기다.
//
// 이 모듈은 결정만 한다. 기다리지도, 부르지도, 포기하지도 않는다. 순수 함수라
// 경계를 단위 시험으로 고정할 수 있다.

export const CONVERGE_RATE_WAIT_CAP_MS = 150_000; // 셸 헬퍼의 기본 상한(150초)과 맞춘다
export const CONVERGE_RATE_RESERVE = 50;          // 이만큼은 남겨 둔다

export const RATE_ACTIONS = Object.freeze({
  proceed: 'proceed', // 그대로 진행한다
  wait: 'wait',       // waitMs 만큼 기다린 뒤 같은 요청을 한 번 더
  defer: 'defer',     // 더 부르지 않고 물러난다
});

const asFiniteNumber = value => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return /^-?\d+(?:\.\d+)?$/.test(text) ? Number(text) : null;
};

const positiveCap = value => {
  const n = asFiniteNumber(value);
  return n !== null && n > 0 ? n : CONVERGE_RATE_WAIT_CAP_MS;
};

/**
 * 시작 전 공짜 점검. GET /rate_limit 의 core 자원을 그대로 받는다.
 * 남은 호출이 예비분 아래면, 한 번도 부르지 않고 물러난다.
 */
export function decidePreflight({ remaining, resetAt, nowMs = Date.now(), reserve = CONVERGE_RATE_RESERVE, capMs } = {}) {
  const left = asFiniteNumber(remaining);
  const floor = asFiniteNumber(reserve);
  const reserveFloor = floor !== null && floor >= 0 ? floor : CONVERGE_RATE_RESERVE;
  // 못 읽으면 막지 않는다. 점검이 일을 가로막는 또 하나의 이유가 되면 안 된다.
  if (left === null) return Object.freeze({ action: RATE_ACTIONS.proceed, waitMs: 0, reason: 'budget_unknown' });
  if (left > reserveFloor) return Object.freeze({ action: RATE_ACTIONS.proceed, waitMs: 0, reason: 'budget_available' });

  const cap = positiveCap(capMs);
  const reset = asFiniteNumber(resetAt);
  const now = asFiniteNumber(nowMs);
  if (reset !== null && now !== null && reset > now && reset - now <= cap) {
    return Object.freeze({ action: RATE_ACTIONS.wait, waitMs: Math.ceil(reset - now) + 2000, reason: 'budget_resets_within_cap' });
  }
  return Object.freeze({ action: RATE_ACTIONS.defer, waitMs: 0, reason: left <= 0 ? 'budget_exhausted' : 'budget_below_reserve' });
}

/**
 * 응답 하나에 대한 결정. budget 은 inspectGitHubBudget() 의 결과를 그대로 받는다.
 * 이미 한 번 기다렸으면 다시 기다리지 않는다.
 */
export function decideRateLimitAction({ budget, nowMs = Date.now(), capMs, alreadyWaited = false } = {}) {
  if (!budget || typeof budget !== 'object' || budget.limited !== true) {
    // 권한 403·검증 오류 등은 할당량 거부가 아니다. 여기서 기다리거나 물러나면
    // 명확한 거부가 조용한 정체로 바뀐다. 부르는 쪽의 기존 처리에 맡긴다.
    return Object.freeze({ action: RATE_ACTIONS.proceed, waitMs: 0, reason: 'not_rate_limited' });
  }
  if (alreadyWaited === true) {
    return Object.freeze({ action: RATE_ACTIONS.defer, waitMs: 0, reason: 'wait_already_spent' });
  }

  const cap = positiveCap(capMs);
  const now = asFiniteNumber(nowMs);
  // 응답이 스스로 말한 시각만 쓴다. until 은 inspectGitHubBudget 이
  // retry-after / x-ratelimit-reset 에서 세운 값이다.
  const until = asFiniteNumber(budget.until);
  if (until === null || now === null || until <= now) {
    return Object.freeze({ action: RATE_ACTIONS.defer, waitMs: 0, reason: 'no_stated_return_time' });
  }
  const waitMs = Math.ceil(until - now) + 2000;
  if (waitMs > cap) {
    return Object.freeze({ action: RATE_ACTIONS.defer, waitMs: 0, reason: 'return_time_beyond_cap' });
  }
  return Object.freeze({ action: RATE_ACTIONS.wait, waitMs, reason: budget.reason === 'secondary_rate_limit' ? 'secondary_rate_limit' : 'primary_rate_limit' });
}

/** 물러난 사실을 한 줄로 남긴다. 사람이 로그에서 바로 알아볼 수 있어야 한다. */
export function deferralNotice({ reason, pr = null, branch = null, headSha = null, resetAt = null } = {}) {
  return Object.freeze({
    ok: false,
    action: 'convergence-rate-deferred',
    reason: String(reason || 'rate_limited'),
    pr, branch,
    head: headSha ? String(headSha).slice(0, 12) : null,
    resetAt: asFiniteNumber(resetAt),
    note: '할당량 때문에 물러났다. PR 내용의 문제가 아니다. 예약된 정합 작업이 다시 끌고 온다.',
  });
}
