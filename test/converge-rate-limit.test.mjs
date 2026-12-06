// CONVERGE-RATE-DEFER-001 의 결정 경계.
//
// 시험은 inspectGitHubBudget 의 실제 결과를 먹인다. 예산 판정을 여기서 다시
// 구현하면, 두 쪽이 서로 어긋나도 시험은 통과해 버린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  decidePreflight, decideRateLimitAction, deferralNotice,
  RATE_ACTIONS, CONVERGE_RATE_WAIT_CAP_MS, CONVERGE_RATE_RESERVE,
} from '../scripts/lib/converge-rate-limit.mjs';
import { inspectGitHubBudget } from '../scripts/github-api-budget-guard.mjs';

const NOW = 1_796_500_000_000;
const budgetFor = ({ status = 403, remaining = 0, resetAt = NOW + 60_000, retryAfter = null, message = 'API rate limit exceeded' } = {}) =>
  inspectGitHubBudget({
    status,
    headers: {
      'x-ratelimit-remaining': remaining === null ? '' : String(remaining),
      'x-ratelimit-limit': '5000',
      'x-ratelimit-reset': resetAt === null ? '' : String(Math.floor(resetAt / 1000)),
      ...(retryAfter === null ? {} : { 'retry-after': String(retryAfter) }),
    },
    body: { message },
    nowMs: NOW,
  });

// ── 시작 전 공짜 점검 ────────────────────────────────────────────────

test('남은 호출이 넉넉하면 그대로 진행한다', () => {
  const out = decidePreflight({ remaining: 4000, resetAt: NOW + 600_000, nowMs: NOW });
  assert.equal(out.action, RATE_ACTIONS.proceed);
  assert.equal(out.reason, 'budget_available');
});

test('남은 호출이 바닥나고 회복이 멀면 한 번도 부르지 않고 물러난다', () => {
  const out = decidePreflight({ remaining: 0, resetAt: NOW + 3_000_000, nowMs: NOW });
  assert.equal(out.action, RATE_ACTIONS.defer);
  assert.equal(out.reason, 'budget_exhausted');
  assert.equal(out.waitMs, 0);
});

test('회복이 상한 안이면 기다린다', () => {
  const out = decidePreflight({ remaining: 0, resetAt: NOW + 30_000, nowMs: NOW });
  assert.equal(out.action, RATE_ACTIONS.wait);
  assert.ok(out.waitMs > 30_000 && out.waitMs <= 40_000, String(out.waitMs));
});

test('예비분 이하도 바닥으로 본다', () => {
  assert.equal(decidePreflight({ remaining: CONVERGE_RATE_RESERVE, resetAt: NOW + 3_000_000, nowMs: NOW }).action, RATE_ACTIONS.defer);
  assert.equal(decidePreflight({ remaining: CONVERGE_RATE_RESERVE + 1, resetAt: NOW + 3_000_000, nowMs: NOW }).action, RATE_ACTIONS.proceed);
});

test('남은 호출을 읽지 못하면 막지 않는다', () => {
  // 점검이 일을 가로막는 또 하나의 이유가 되면 안 된다.
  for (const remaining of [null, undefined, '', '  ', 'many', {}, [], NaN, true, false]) {
    const out = decidePreflight({ remaining, resetAt: NOW + 10_000, nowMs: NOW });
    assert.equal(out.action, RATE_ACTIONS.proceed, JSON.stringify(remaining));
    assert.equal(out.reason, 'budget_unknown');
  }
});

test('회복 시각이 없거나 이미 지났으면 기다리지 않고 물러난다', () => {
  for (const resetAt of [null, undefined, NaN, 'soon', {}, [], NOW, NOW - 1, 0]) {
    const out = decidePreflight({ remaining: 0, resetAt, nowMs: NOW });
    assert.equal(out.action, RATE_ACTIONS.defer, JSON.stringify(resetAt));
  }
});

test('엉뚱한 상한은 기본 상한으로 떨어진다', () => {
  for (const capMs of [null, undefined, 0, -1, 'abc', {}, [], NaN]) {
    const out = decidePreflight({ remaining: 0, resetAt: NOW + CONVERGE_RATE_WAIT_CAP_MS - 5_000, nowMs: NOW, capMs });
    assert.equal(out.action, RATE_ACTIONS.wait, JSON.stringify(capMs));
  }
  assert.equal(decidePreflight({ remaining: 0, resetAt: NOW + CONVERGE_RATE_WAIT_CAP_MS + 60_000, nowMs: NOW }).action, RATE_ACTIONS.defer);
});

test('엉뚱한 예비분은 기본 예비분으로 떨어진다', () => {
  for (const reserve of [null, undefined, -5, 'abc', {}, [], NaN]) {
    assert.equal(decidePreflight({ remaining: 10, resetAt: NOW + 3_000_000, nowMs: NOW, reserve }).action, RATE_ACTIONS.defer, JSON.stringify(reserve));
  }
  // 0 은 뜻이 있는 값이다 — 한 번이라도 남으면 진행.
  assert.equal(decidePreflight({ remaining: 1, resetAt: NOW + 3_000_000, nowMs: NOW, reserve: 0 }).action, RATE_ACTIONS.proceed);
  assert.equal(decidePreflight({ remaining: 0, resetAt: NOW + 3_000_000, nowMs: NOW, reserve: 0 }).action, RATE_ACTIONS.defer);
});

// ── 응답 하나에 대한 결정 ───────────────────────────────────────────

test('할당량 거부가 아니면 손대지 않는다', () => {
  // 권한 403 은 명확한 거부다. 기다리거나 물러나면 조용한 정체가 된다.
  const permission = budgetFor({ status: 403, remaining: 4999, message: 'Resource not accessible by integration' });
  assert.equal(permission.limited, false, '권한 403 을 할당량으로 읽으면 안 된다');
  const out = decideRateLimitAction({ budget: permission, nowMs: NOW });
  assert.equal(out.action, RATE_ACTIONS.proceed);
  assert.equal(out.reason, 'not_rate_limited');
});

test('정상 응답도 손대지 않는다', () => {
  const ok = budgetFor({ status: 200, remaining: 4000, message: '' });
  assert.equal(decideRateLimitAction({ budget: ok, nowMs: NOW }).action, RATE_ACTIONS.proceed);
});

test('예산 판정이 없거나 모양이 아니면 손대지 않는다', () => {
  for (const budget of [null, undefined, {}, [], 'limited', 0, true, { limited: 'true' }, { limited: 1 }]) {
    const out = decideRateLimitAction({ budget, nowMs: NOW });
    assert.equal(out.action, RATE_ACTIONS.proceed, JSON.stringify(budget));
  }
});

test('회복 시각이 상한 안이면 한 번 기다린다', () => {
  const out = decideRateLimitAction({ budget: budgetFor({ resetAt: NOW + 45_000 }), nowMs: NOW });
  assert.equal(out.action, RATE_ACTIONS.wait);
  assert.ok(out.waitMs > 0 && out.waitMs <= CONVERGE_RATE_WAIT_CAP_MS, String(out.waitMs));
});

test('기다림은 한 번뿐이다', () => {
  const budget = budgetFor({ resetAt: NOW + 45_000 });
  assert.equal(decideRateLimitAction({ budget, nowMs: NOW, alreadyWaited: true }).action, RATE_ACTIONS.defer);
  assert.equal(decideRateLimitAction({ budget, nowMs: NOW, alreadyWaited: true }).reason, 'wait_already_spent');
});

test('alreadyWaited 는 참값일 때만 작동한다', () => {
  const budget = budgetFor({ resetAt: NOW + 45_000 });
  for (const alreadyWaited of ['true', 1, {}, [], 'yes']) {
    assert.equal(decideRateLimitAction({ budget, nowMs: NOW, alreadyWaited }).action, RATE_ACTIONS.wait, String(alreadyWaited));
  }
});

test('회복이 상한 너머면 기다리지 않고 물러난다', () => {
  const out = decideRateLimitAction({ budget: budgetFor({ resetAt: NOW + 3_000_000 }), nowMs: NOW });
  assert.equal(out.action, RATE_ACTIONS.defer);
  assert.equal(out.reason, 'return_time_beyond_cap');
  assert.equal(out.waitMs, 0);
});

test('돌아올 시각을 말하지 않으면 기다리지 않는다', () => {
  // 지연을 추측하면 명확한 거부가 조용한 정체로 바뀐다.
  const budget = { limited: true, until: null, reason: 'primary_rate_limit' };
  assert.equal(decideRateLimitAction({ budget, nowMs: NOW }).action, RATE_ACTIONS.defer);
  for (const until of [undefined, NaN, 'soon', {}, [], NOW, NOW - 1]) {
    assert.equal(decideRateLimitAction({ budget: { limited: true, until }, nowMs: NOW }).action, RATE_ACTIONS.defer, JSON.stringify(until));
  }
});

test('2차 제한도 같은 규칙을 따른다', () => {
  const budget = budgetFor({ status: 429, remaining: 120, retryAfter: 30, message: 'You have exceeded a secondary rate limit' });
  assert.equal(budget.limited, true);
  const out = decideRateLimitAction({ budget, nowMs: NOW });
  assert.equal(out.action, RATE_ACTIONS.wait);
});

test('지금 시각을 읽지 못하면 기다리지 않는다', () => {
  const budget = budgetFor({ resetAt: NOW + 45_000 });
  for (const nowMs of [null, undefined, NaN, 'now', {}, []]) {
    assert.equal(decideRateLimitAction({ budget, nowMs }).action, RATE_ACTIONS.defer, JSON.stringify(nowMs));
  }
});

test('결정 결과는 바꿀 수 없다', () => {
  const out = decideRateLimitAction({ budget: budgetFor({ resetAt: NOW + 45_000 }), nowMs: NOW });
  assert.throws(() => { out.action = RATE_ACTIONS.proceed; }, TypeError);
  assert.throws(() => { decidePreflight({ remaining: 4000, nowMs: NOW }).action = 'x'; }, TypeError);
});

// ── 사람이 로그에서 알아볼 수 있어야 한다 ──────────────────────────

test('물러난 기록은 PR 문제가 아님을 분명히 말한다', () => {
  const notice = deferralNotice({ reason: 'budget_exhausted', pr: 11114, branch: 'ai/claude/orch_recovery_x', headSha: 'abcdef1234567890', resetAt: NOW });
  assert.equal(notice.action, 'convergence-rate-deferred');
  assert.equal(notice.ok, false);
  assert.equal(notice.head.length, 12);
  assert.match(notice.note, /PR 내용의 문제가 아니다/);
  assert.throws(() => { notice.reason = 'x'; }, TypeError);
});

// ── 이미 합의된 규칙과 어긋나지 않는다(표류 방지) ──────────────────

test('셸 헬퍼와 같은 상한을 쓴다', () => {
  // scripts/github-status-transient.sh 의 기본 상한(초)과 맞춰 둔다.
  const shell = readFileSync(new URL('../scripts/github-status-transient.sh', import.meta.url), 'utf8');
  const match = shell.match(/cap="\$\{2:-(\d+)\}"/);
  assert.ok(match, '셸 헬퍼에서 기본 상한을 찾지 못했다');
  assert.equal(CONVERGE_RATE_WAIT_CAP_MS, Number(match[1]) * 1000,
    '셸 헬퍼의 상한이 바뀌었다. 두 쪽이 다른 상한을 쓰면 같은 거부에 다르게 반응한다');
});

test('converge 스크립트가 이 결정을 실제로 쓴다', () => {
  // 모듈만 있고 쓰이지 않으면 아무것도 고쳐지지 않는다.
  const src = readFileSync(new URL('../scripts/converge-orchestrated-pr-merge.mjs', import.meta.url), 'utf8');
  assert.match(src, /converge-rate-limit\.mjs/, 'converge 가 결정 모듈을 불러오지 않는다');
  assert.match(src, /decidePreflight/, 'converge 가 공짜 선점검을 쓰지 않는다');
  assert.match(src, /decideRateLimitAction/, 'converge 가 응답별 결정을 쓰지 않는다');
  // 정의만 있고 부르지 않으면 아무것도 고쳐지지 않는다. 호출 자리를 본다.
  assert.match(src, /^await preflightBudget\(\);$/m, 'converge 가 선점검을 실제로 부르지 않는다');
  assert.match(src, /throw new ConvergeRateDeferred/, 'converge 가 할당량 거부를 따로 다루지 않는다');
});
