import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, cpSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pressureFrom, decideStep, plan, apply, POLICY_PATH, STATE_PATH } from '../scripts/schedule-governor.mjs';
import { runsPerDay } from '../scripts/scheduled-jobs-inventory.mjs';

const root = new URL('..', import.meta.url).pathname;
const policy = JSON.parse(readFileSync(join(root, POLICY_PATH), 'utf8'));
const state = JSON.parse(readFileSync(join(root, STATE_PATH), 'utf8'));
const now = Date.parse('2026-12-05T00:53:00Z');

test('policy ladders only slow down from the baseline and the current step exists in the source file', () => {
  for (const l of policy.ladders) {
    for (let i = 1; i < l.steps.length; i++) assert.ok(runsPerDay(l.steps[i]) < runsPerDay(l.steps[i - 1]), `${l.source} step ${i} must be slower`);
    const step = state.jobs[l.source]?.step ?? 0;
    assert.ok(readFileSync(join(root, l.source), 'utf8').includes(l.steps[step]), `${l.source} must currently run ${l.steps[step]}`);
  }
});

test('protected jobs (payments, orders, auth, backup, deploy window, DB liveness) are never governed', () => {
  const governed = new Set(policy.ladders.map(l => l.source));
  for (const f of policy.fixed.examples) assert.ok(!governed.has(f), f);
});

test('pressure levels follow CF-QUOTA-001 thresholds', () => {
  assert.equal(pressureFrom({ percent: 80 }, policy).level, 'high');
  assert.equal(pressureFrom({ percent: 10, state: 'protect' }, policy).level, 'high');
  assert.equal(pressureFrom({ percent: 55 }, policy).level, 'elevated');
  assert.equal(pressureFrom({ percent: 40 }, policy).level, 'normal');
  assert.equal(pressureFrom({ percent: 12 }, policy).level, 'low');
  assert.equal(pressureFrom({}, policy).level, 'unknown');
});

test('decisions: slow one step under pressure, recover when quiet, respect cooldown and watcher failures', () => {
  const ladder = { steps: ['*/15 * * * *', '*/30 * * * *', '7 * * * *'], class: 'watcher' };
  const high = { level: 'high', percent: 80 }, low = { level: 'low', percent: 10 }, elevated = { level: 'elevated', percent: 55 };
  assert.equal(decideStep({ ladder, currentStep: 0, pressure: high, now, policy }).step, 1);
  assert.equal(decideStep({ ladder, currentStep: 1, pressure: high, now, policy }).step, 2);
  assert.equal(decideStep({ ladder, currentStep: 2, pressure: high, now, policy }).step, 2);
  assert.equal(decideStep({ ladder, currentStep: 0, pressure: elevated, now, policy }).step, 1);
  assert.equal(decideStep({ ladder, currentStep: 2, pressure: elevated, now, policy }).step, 2);
  assert.equal(decideStep({ ladder, currentStep: 2, pressure: low, now, policy }).step, 1);
  assert.equal(decideStep({ ladder, currentStep: 0, pressure: low, now, policy }).step, 0);
  assert.equal(decideStep({ ladder, currentStep: 0, pressure: high, recentFailures: 2, now, policy }).step, 0);
  assert.equal(decideStep({ ladder, currentStep: 0, pressure: high, lastChangedAt: '2026-12-04T20:00:00Z', now, policy }).step, 0);
  assert.equal(decideStep({ ladder, currentStep: 1, pressure: { level: 'unknown' }, now, policy }).step, 1);
});

test('apply rewrites only the governed cron, updates registry, state and log (sandbox copy)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gov-'));
  for (const f of ['config', 'docs', '.github/workflows']) { mkdirSync(join(dir, f), { recursive: true }); cpSync(join(root, f), join(dir, f), { recursive: true }); }
  for (const l of policy.ladders.filter(l => l.kind === 'worker')) cpSync(join(root, l.source), join(dir, l.source));
  const result = plan({ policy, state: JSON.parse(JSON.stringify(state)), report: { percent: 85, state: 'warning' }, now });
  assert.ok(result.changes.length > 0 && result.changes.length <= policy.rules.maxChangesPerRun);
  apply(result, { now: new Date(now), root: dir });
  const c = result.changes[0];
  assert.ok(readFileSync(join(dir, c.source), 'utf8').includes(c.to));
  const reg = JSON.parse(readFileSync(join(dir, 'config/scheduled-jobs-registry.json'), 'utf8'));
  const job = reg.jobs.find(j => j.source === c.source && j.cron === c.to);
  assert.ok(job && /자동 조절 2026-12-05/.test(job.reason));
  assert.equal(JSON.parse(readFileSync(join(dir, STATE_PATH), 'utf8')).jobs[c.source].step, c.toStep);
  assert.match(readFileSync(join(dir, 'docs/EKODI-SCHEDULE-GOVERNOR-LOG.md'), 'utf8'), /사용량 85% \(high/);
});
