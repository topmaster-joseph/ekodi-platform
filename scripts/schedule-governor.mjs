#!/usr/bin/env node
// EKODI-SCHED-GOVERNOR-001: 시스템 상황(Cloudflare 사용량 CF-QUOTA-001, 감시 작업 실패)을 보고
// 정해진 사다리(ladders) 안에서만 예약 주기를 늦추거나 원래대로 되돌린다. 모든 변경은 기록한다.
// 사용: node scripts/schedule-governor.mjs --quota=report.json [--failures=failures.json] [--apply] [--now=ISO]
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inventory, readRegistry, renderDoc, runsPerDay, describeKst } from './scheduled-jobs-inventory.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const P = f => join(ROOT, f);
export const POLICY_PATH = 'config/schedule-governor-policy.json';
export const STATE_PATH = 'config/schedule-governor-state.json';
export const LOG_PATH = 'docs/EKODI-SCHEDULE-GOVERNOR-LOG.md';

export function pressureFrom(report, policy) {
  const s = policy.signals.pressure;
  const percent = Number(report?.percent);
  const state = String(report?.state || '').toLowerCase();
  if (!Number.isFinite(percent)) return { level: 'unknown', percent: null, state };
  if (s.protectStates.includes(state) || report?.skipNonessential === true || percent >= s.highPercent) return { level: 'high', percent, state };
  if (percent >= s.elevatedPercent) return { level: 'elevated', percent, state };
  if (percent < policy.signals.recoverBelowPercent) return { level: 'low', percent, state };
  return { level: 'normal', percent, state };
}

// 한 작업에 대한 다음 단계 결정 (순수 함수)
export function decideStep({ ladder, currentStep, pressure, recentFailures = 0, lastChangedAt, now, policy }) {
  const last = ladder.steps.length - 1;
  const cooldownMs = policy.rules.cooldownHours * 3600e3;
  if (lastChangedAt && now - Date.parse(lastChangedAt) < cooldownMs) return { step: currentStep, why: '최근 변경 후 대기 시간 안' };
  if (pressure.level === 'unknown') return { step: currentStep, why: '사용량 신호 없음 — 유지' };
  let target = currentStep;
  if (pressure.level === 'high') target = Math.min(last, currentStep + policy.rules.stepPerRun);
  else if (pressure.level === 'elevated') target = currentStep < Math.min(1, last) ? currentStep + 1 : currentStep;
  else if (pressure.level === 'low') target = Math.max(0, currentStep - policy.rules.stepPerRun);
  if (target > currentStep && ladder.class === 'watcher' && recentFailures > 0 && policy.rules.doNotSlowWatchersWithRecentFailures)
    return { step: currentStep, why: `최근 실패 ${recentFailures}건 — 감시 작업은 늦추지 않음` };
  return { step: target, why: target === currentStep ? '유지' : target > currentStep ? `사용량 ${pressure.percent}% (${pressure.level}) — 주기 완화` : `사용량 ${pressure.percent}% (${pressure.level}) — 기본 주기로 복귀` };
}

function replaceCron(text, kind, from, to) {
  if (kind === 'github') {
    const re = new RegExp(`(^\\s*-\\s*cron:\\s*['"])${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(['"])`, 'm');
    if (!re.test(text)) throw new Error(`cron ${from} not found`);
    return text.replace(re, `$1${to}$2`);
  }
  const re = new RegExp(`(^\\s*crons\\s*=\\s*\\[[^\\]]*")${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(")`, 'm');
  if (!re.test(text)) throw new Error(`cron ${from} not found`);
  return text.replace(re, `$1${to}$2`);
}

export function plan({ policy, state, report, failures = {}, now = Date.now() }) {
  const pressure = pressureFrom(report, policy);
  const changes = [], kept = [];
  for (const ladder of policy.ladders) {
    const st = state.jobs[ladder.source] || { step: 0 };
    const d = decideStep({ ladder, currentStep: st.step, pressure, recentFailures: failures[ladder.source] || 0, lastChangedAt: st.changedAt, now, policy });
    (d.step !== st.step ? changes : kept).push({ source: ladder.source, kind: ladder.kind, from: ladder.steps[st.step], to: ladder.steps[d.step], fromStep: st.step, toStep: d.step, why: d.why });
  }
  return { pressure, changes: changes.slice(0, policy.rules.maxChangesPerRun), kept };
}

export function apply(result, { now = new Date(), root = ROOT } = {}) {
  const policy = JSON.parse(readFileSync(join(root, POLICY_PATH), 'utf8'));
  const state = JSON.parse(readFileSync(join(root, STATE_PATH), 'utf8'));
  const registryPath = join(root, 'config/scheduled-jobs-registry.json');
  const registry = JSON.parse(readFileSync(registryPath, 'utf8'));
  const day = now.toISOString().slice(0, 10);
  for (const c of result.changes) {
    const file = join(root, c.source);
    writeFileSync(file, replaceCron(readFileSync(file, 'utf8'), c.kind, c.from, c.to));
    state.jobs[c.source] = { step: c.toStep, cron: c.to, changedAt: now.toISOString(), why: c.why };
    const j = registry.jobs.find(x => x.source === c.source && x.cron === c.from);
    if (j) {
      j.cron = c.to; j.id = j.id.replace(new RegExp(`${c.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), c.to);
      j.reason = `${j.reason.replace(/ \| 자동 조절.*$/, '')} | 자동 조절 ${day}: ${c.why} (EKODI-SCHED-GOVERNOR-001, 기본 ${policy.ladders.find(l => l.source === c.source).steps[0]})`;
      j.decided = `${day} (EKODI 자동 조절)`;
    }
  }
  writeFileSync(join(root, STATE_PATH), JSON.stringify(state, null, 2) + '\n');
  writeFileSync(registryPath, JSON.stringify(registry, null, 2) + '\n');
  const logPath = join(root, LOG_PATH);
  const p = result.pressure;
  const lines = [`\n## ${now.toISOString().replace('T', ' ').slice(0, 16)} UTC — 사용량 ${p.percent ?? '미확인'}% (${p.level}${p.state ? ', ' + p.state : ''})`];
  if (!result.changes.length) lines.push('- 변경 없음 (모든 대상 유지)');
  for (const c of result.changes) lines.push(`- \`${c.source}\`: \`${c.from}\` (${describeKst(c.from)}, 하루 ${Math.round(runsPerDay(c.from))}회) → \`${c.to}\` (${describeKst(c.to)}, 하루 ${Math.round(runsPerDay(c.to))}회) — ${c.why}`);
  appendFileSync(logPath, lines.join('\n') + '\n');
  return state;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = new Map(process.argv.slice(2).map(a => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.length ? v.join('=') : 'true']; }));
  const policy = JSON.parse(readFileSync(P(POLICY_PATH), 'utf8'));
  const state = JSON.parse(readFileSync(P(STATE_PATH), 'utf8'));
  let report = null; try { if (args.get('quota') && existsSync(args.get('quota'))) report = JSON.parse(readFileSync(args.get('quota'), 'utf8')); } catch { report = null; }
  const failures = args.get('failures') && existsSync(args.get('failures')) ? JSON.parse(readFileSync(args.get('failures'), 'utf8')) : {};
  const now = args.get('now') ? new Date(args.get('now')) : new Date();
  const result = plan({ policy, state, report, failures, now: now.getTime() });
  console.log(JSON.stringify({ pressure: result.pressure, changes: result.changes }, null, 2));
  if (args.get('apply') === 'true' && result.changes.length && policy.mode === 'auto') {
    apply(result, { now });
    writeFileSync(P('docs/EKODI-SCHEDULED-JOBS.md'), renderDoc(readRegistry()));
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=true\n`);
  } else if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=false\n`);
}
