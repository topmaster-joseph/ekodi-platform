// CONVERGE-MERGE-TURN-001 (owner approval 2026-12-07 01:11 KST): one-at-a-time update+merge.
// Evidence: with main moving every few minutes, every behind PR updated its branch, re-ran
// CI and fell behind again (#11217 looped 1h16m; 50 of 100 convergence runs were cancelled
// chasers). Now a behind PR updates only when no older orchestrator PR holds the turn, and
// every merge wakes the next PRs in line. Safety (up-to-date before merge) is unchanged.
export const ORCH_BRANCH = /^ai\/[a-zA-Z0-9._-]+\/orch_[a-zA-Z0-9_-]+$/;
export const TURN_PENDING_WINDOW_MS = 20 * 60 * 1000; // an older PR re-running CI after its own update
export const TURN_READY_WINDOW_MS = 45 * 60 * 1000;   // an older green PR about to update/merge
export const TURN_MAX_HOLDER_CHECKS = 5;
export const TURN_WAKE_COUNT = 3;

export function orchestratorQueue(pulls, selfNumber) {
  return (Array.isArray(pulls) ? pulls : [])
    .filter(p => p && p.state === 'open' && p.draft !== true && p.base?.ref === 'main'
      && ORCH_BRANCH.test(String(p.head?.ref || '')) && p.number !== selfNumber)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.number - b.number);
}

// state: 'ready' (required checks green), 'pending', 'failed'
export function holdsTurn({ state, updatedAt, nowMs }) {
  const age = nowMs - Date.parse(updatedAt || 0);
  if (!Number.isFinite(age)) return false;
  if (state === 'ready') return age <= TURN_READY_WINDOW_MS;
  if (state === 'pending') return age <= TURN_PENDING_WINDOW_MS;
  return false;
}

export function requiredState(required, statuses) {
  const get = k => statuses?.get ? statuses.get(k)?.state : statuses?.[k];
  if (required.some(k => ['failure', 'error'].includes(get(k)))) return 'failed';
  return required.every(k => get(k) === 'success') ? 'ready' : 'pending';
}

export function olderThan(queue, self) {
  const t = Date.parse(self?.created_at || 0);
  return queue.filter(p => Date.parse(p.created_at) < t || (Date.parse(p.created_at) === t && p.number < self.number));
}

// Wake only PRs that moved within a day: the queue also holds weeks-old stalled release PRs
// (first production wake hit #8868/#8897/#8995 from November instead of live work).
export const TURN_WAKE_ACTIVE_MS = 24 * 60 * 60 * 1000;
export function wakeCandidates(queue, nowMs, limit = TURN_WAKE_COUNT) {
  return (Array.isArray(queue) ? queue : []).filter(p => nowMs - Date.parse(p.updated_at || 0) <= TURN_WAKE_ACTIVE_MS).slice(0, limit);
}
