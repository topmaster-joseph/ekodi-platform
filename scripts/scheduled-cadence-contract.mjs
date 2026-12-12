// EKODI-SCHED-CADENCE-001: assert what a schedule must GUARANTEE, not what it
// currently says.
//
// 2026-12-13: two separate guards had pinned a cron string literally
// (`crons = ["* * * * *"]` for marketing publishing, `cron: '*/15 * * * *'`
// here). Each was written to protect something real — "production owns the
// scheduler", "completion reconciliation keeps running" — but by freezing the
// cadence they also froze it against deliberate, owner-approved change: the
// EKODI Schedule Governor could not reduce a single cadence without a guard
// refusing the release. A snapshot of the world is not an invariant.
//
// So a cadence contract here states three things that stay true as the numbers
// move: a schedule exists, it matches the authoritative registry (so a cron can
// never drift silently), and it fires at least as often as the floor the job
// needs. A guard that only pinned the registry match would let a safety net
// decay to once a day unnoticed; a guard that only pinned the floor would let
// the registry and the workflow disagree. Both are needed.

const FIELD_BOUNDS = Object.freeze([
  Object.freeze({ name: 'minute', min: 0, max: 59 }),
  Object.freeze({ name: 'hour', min: 0, max: 23 }),
  Object.freeze({ name: 'dayOfMonth', min: 1, max: 31 }),
  Object.freeze({ name: 'month', min: 1, max: 12 }),
  Object.freeze({ name: 'dayOfWeek', min: 0, max: 6 }),
]);

// Expand one cron field into the set of values it matches, or null when the
// field is not something this contract understands. Returning null (rather than
// guessing) keeps the caller fail-closed on names like `MON` or `@hourly`,
// which GitHub Actions does not accept in `schedule.cron` anyway.
export function expandCronField(field, min, max) {
  const text = String(field ?? '').trim();
  if (!text) return null;
  const values = new Set();
  for (const part of text.split(',')) {
    const piece = part.trim();
    if (!piece) return null;
    const stepped = /^(.+)\/(\d+)$/.exec(piece);
    const rangeText = stepped ? stepped[1].trim() : piece;
    const step = stepped ? Number(stepped[2]) : 1;
    if (!Number.isInteger(step) || step < 1) return null;
    let lo;
    let hi;
    if (rangeText === '*') {
      lo = min;
      hi = max;
    } else if (/^\d+-\d+$/.test(rangeText)) {
      const [a, b] = rangeText.split('-').map(Number);
      lo = a;
      hi = b;
    } else if (/^\d+$/.test(rangeText)) {
      lo = Number(rangeText);
      hi = stepped ? max : lo;
    } else {
      return null;
    }
    if (lo < min || hi > max || lo > hi) return null;
    for (let value = lo; value <= hi; value += step) values.add(value);
  }
  return values.size ? values : null;
}

export function parseCron(cron) {
  const fields = String(cron ?? '').trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const parsed = {};
  for (let index = 0; index < FIELD_BOUNDS.length; index += 1) {
    const bound = FIELD_BOUNDS[index];
    const values = expandCronField(fields[index], bound.min, bound.max);
    if (!values) return null;
    parsed[bound.name] = values;
  }
  return parsed;
}

function coversEveryValue(values, min, max) {
  if (!values) return false;
  for (let value = min; value <= max; value += 1) if (!values.has(value)) return false;
  return true;
}

// "At least hourly" means: on every day of every month, in every hour, the job
// fires at least once. Anything that narrows the hour, day, month or weekday
// field breaks that guarantee, however many minutes it lists.
export function firesAtLeastHourly(cron) {
  const parsed = parseCron(cron);
  if (!parsed) return false;
  // No minute check: expandCronField never yields an empty set (it returns null
  // instead), so a `minute.size >= 1` guard here could not fail and would only
  // look like protection. Removed rather than kept unprovable.
  return coversEveryValue(parsed.hour, 0, 23)
    && coversEveryValue(parsed.dayOfMonth, 1, 31)
    && coversEveryValue(parsed.month, 1, 12)
    && coversEveryValue(parsed.dayOfWeek, 0, 6);
}

// The registry's own `id` embeds the cron string, so it changes whenever the
// cadence changes; `source` is the stable key.
export function registryCronFor(registry, source) {
  const jobs = Array.isArray(registry?.jobs) ? registry.jobs : [];
  const matches = jobs.filter(job => String(job?.source || '') === source);
  if (matches.length !== 1) return null;
  return String(matches[0].cron || '').trim() || null;
}

export function workflowScheduleCrons(workflowText) {
  const text = String(workflowText ?? '');
  const schedule = /^on:[\s\S]*?^\s{2}schedule:\s*$([\s\S]*?)(?=^\s{0,2}\S|\Z)/m.exec(text);
  if (!schedule) return [];
  return [...schedule[1].matchAll(/^\s*-\s*cron:\s*['"]?([^'"\n#]+?)['"]?\s*(?:#.*)?$/gm)]
    .map(match => match[1].trim())
    .filter(Boolean);
}

// Returns a list of failure messages; empty means the contract holds. Each
// message names which of the three guarantees broke, so removing any one of
// them cannot be mistaken for removing another.
export function checkScheduledCadence({ workflowText, registry, source, registryPath = 'config/scheduled-jobs-registry.json', label = source, atLeastHourly = false }) {
  const failures = [];
  const crons = workflowScheduleCrons(workflowText);
  if (!crons.length) {
    failures.push(label + ': no schedule cron found in the workflow');
    return failures;
  }
  const registryCron = registryCronFor(registry, source);
  if (!registryCron) {
    failures.push(label + ': ' + registryPath + ' has no single entry for ' + source);
  } else if (!crons.includes(registryCron)) {
    failures.push(label + ': cron drifted from the registry — workflow has ' + JSON.stringify(crons)
      + ' but ' + registryPath + ' records ' + JSON.stringify(registryCron));
  }
  if (atLeastHourly) {
    const tooSlow = crons.filter(cron => !firesAtLeastHourly(cron));
    if (tooSlow.length) {
      failures.push(label + ': must run at least once every hour, but ' + JSON.stringify(tooSlow)
        + ' does not fire in every hour of every day');
    }
  }
  return failures;
}
