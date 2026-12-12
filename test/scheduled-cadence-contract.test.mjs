import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  checkScheduledCadence,
  cronFiringTimes,
  expandCronField,
  firesAtLeastHourly,
  gateFiringsPerDay,
  gatesUnreachableBy,
  parseCron,
  registryCronFor,
  tomlCrons,
  workflowScheduleCrons,
} from '../scripts/scheduled-cadence-contract.mjs';

const COMPLETION_WORKFLOW = '.github/workflows/reconcile-orchestrator-completions.yml';
const REGISTRY_PATH = 'config/scheduled-jobs-registry.json';
const read = file => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');

// A workflow body with exactly the shape the completion reconciliation uses:
// workflow_run first, then schedule, then workflow_dispatch.
const workflowWith = crons => `name: Reconcile EKODI Orchestrator Completions

on:
  workflow_run:
    workflows:
      - Deploy Control API
    types: [completed]
${crons === null ? '' : `  schedule:
${crons.map(cron => `    - cron: '${cron}'`).join('\n')}
`}  workflow_dispatch:

permissions:
  actions: read
`;

const registryWith = cron => ({
  schemaVersion: 1,
  jobs: [
    { id: 'gha:other.yml:0 * * * *', source: '.github/workflows/other.yml', cron: '0 * * * *' },
    { id: `gha:reconcile-orchestrator-completions.yml:${cron}`, source: COMPLETION_WORKFLOW, cron },
  ],
});

const checkCompletion = (workflowText, registry) => checkScheduledCadence({
  workflowText,
  registry,
  source: COMPLETION_WORKFLOW,
  registryPath: REGISTRY_PATH,
  label: 'completion reconciliation schedule',
  atLeastHourly: true,
});

test('cron fields expand to the values they really match, and refuse what they do not understand', () => {
  assert.deepEqual([...expandCronField('*/15', 0, 59)], [0, 15, 30, 45]);
  assert.deepEqual([...expandCronField('11,41', 0, 59)], [11, 41]);
  assert.deepEqual([...expandCronField('1-4', 0, 59)], [1, 2, 3, 4]);
  assert.deepEqual([...expandCronField('2-10/4', 0, 59)], [2, 6, 10]);
  assert.deepEqual([...expandCronField('17', 0, 23)], [17]);
  // `5/10` means "from 5 to the end of the field, every 10".
  assert.deepEqual([...expandCronField('5/10', 0, 23)], [5, 15]);

  // Fail closed rather than guess.
  for (const unreadable of ['', '  ', 'MON', '@hourly', '*/0', '60', '-1', '10-2', '3,', '1--2', '*/x']) {
    assert.equal(expandCronField(unreadable, 0, 59), null, JSON.stringify(unreadable) + ' must not be interpreted');
  }
  assert.equal(expandCronField('32', 0, 23), null, 'a value past the field maximum must be refused');
  assert.equal(parseCron('*/15 * * *'), null, 'a four-field cron is not a cron');
  assert.equal(parseCron('*/15 * * * * *'), null, 'a six-field cron is not a cron');
});

test('"at least hourly" means every hour of every day, not merely a small number', () => {
  // These fire in every hour, so the floor holds however the minutes are placed.
  for (const cron of ['* * * * *', '*/15 * * * *', '*/30 * * * *', '11,41 * * * *', '17 * * * *', '0 */1 * * *', '0 0-23 * * *']) {
    assert.equal(firesAtLeastHourly(cron), true, cron + ' fires at least hourly');
  }
  // Each of these skips at least one hour, day, month or weekday — a safety net
  // that quietly stops watching.
  for (const cron of ['0 */4 * * *', '*/15 9-17 * * *', '0 0 * * *', '*/15 * * * 1-5', '*/15 * 1 * *', '*/15 * * 1 *', '0 2 * * 0']) {
    assert.equal(firesAtLeastHourly(cron), false, cron + ' does NOT fire every hour of every day');
  }
  assert.equal(firesAtLeastHourly('nonsense'), false, 'an unreadable cron must never satisfy a floor');
  assert.equal(firesAtLeastHourly(undefined), false);
});

test('the registry is keyed by source, because its id embeds the cadence it records', () => {
  const registry = registryWith('*/15 * * * *');
  assert.equal(registryCronFor(registry, COMPLETION_WORKFLOW), '*/15 * * * *');
  // The id carries the cron, so an id-keyed lookup would break on every tuning.
  assert.match(registry.jobs[1].id, /\*\/15/, 'this test only means something while the id embeds the cron');
  assert.equal(registryCronFor(registry, '.github/workflows/absent.yml'), null);
  assert.equal(registryCronFor({ jobs: [] }, COMPLETION_WORKFLOW), null);
  assert.equal(registryCronFor({}, COMPLETION_WORKFLOW), null);
  // Two entries for one workflow is ambiguous, so it is refused rather than picked.
  assert.equal(registryCronFor({
    jobs: [
      { source: COMPLETION_WORKFLOW, cron: '*/15 * * * *' },
      { source: COMPLETION_WORKFLOW, cron: '*/30 * * * *' },
    ],
  }, COMPLETION_WORKFLOW), null);
});

test('schedule crons are read from the on: schedule block only', () => {
  assert.deepEqual(workflowScheduleCrons(workflowWith(['*/15 * * * *'])), ['*/15 * * * *']);
  assert.deepEqual(workflowScheduleCrons(workflowWith(['*/15 * * * *', '0 3 * * *'])), ['*/15 * * * *', '0 3 * * *']);
  assert.deepEqual(workflowScheduleCrons(workflowWith(null)), [], 'no schedule block means no crons');
  // A cron written in a comment or echoed inside a step is not a schedule.
  assert.deepEqual(workflowScheduleCrons(`name: x\n\non:\n  workflow_dispatch:\n\njobs:\n  a:\n    steps:\n      - run: echo "- cron: '*/15 * * * *'"\n`), []);

  // The decisive case: a `- cron:` line that is NOT under `on: schedule:`.
  // Reading the whole file instead of the schedule block would pick this up and
  // report a schedule the workflow does not actually have.
  const cronOutsideSchedule = `name: x

on:
  workflow_dispatch:

jobs:
  reconcile:
    with:
      - cron: '0 3 * * *'
`;
  assert.deepEqual(workflowScheduleCrons(cronOutsideSchedule), [],
    'a cron outside on: schedule: must never count as a schedule');
  assert.deepEqual(
    checkCompletion(cronOutsideSchedule, registryWith('0 3 * * *')),
    ['completion reconciliation schedule: no schedule cron found in the workflow'],
    'a workflow whose only cron sits outside the schedule block is unscheduled',
  );

  // And when a schedule does exist, a stray `- cron:` elsewhere must not join it.
  const scheduledPlusStray = workflowWith(['*/15 * * * *']) + `
jobs:
  reconcile:
    with:
      - cron: '0 3 * * *'
`;
  assert.deepEqual(workflowScheduleCrons(scheduledPlusStray), ['*/15 * * * *'],
    'only the crons inside on: schedule: are the schedule');
});

test('the owner-approved tuning the Schedule Governor performs is allowed', () => {
  // The governor rewrites the workflow AND the registry in one change.
  assert.deepEqual(checkCompletion(workflowWith(['*/30 * * * *']), registryWith('*/30 * * * *')), [],
    'a recorded cadence reduction that still fires hourly must pass');
  assert.deepEqual(checkCompletion(workflowWith(['11,41 * * * *']), registryWith('11,41 * * * *')), [],
    'an off-the-hour cadence that still fires hourly must pass');
});

test('each of the three guarantees fails on its own, with its own message', () => {
  const missing = checkCompletion(workflowWith(null), registryWith('*/15 * * * *'));
  assert.equal(missing.length, 1);
  assert.match(missing[0], /no schedule cron found/);

  const drifted = checkCompletion(workflowWith(['*/30 * * * *']), registryWith('*/15 * * * *'));
  assert.equal(drifted.length, 1, 'cron drift alone must be reported alone');
  assert.match(drifted[0], /drifted from the registry/);
  assert.match(drifted[0], /\*\/30/);
  assert.match(drifted[0], /\*\/15/);
  assert.match(drifted[0], /config\/scheduled-jobs-registry\.json/);

  const tooSlow = checkCompletion(workflowWith(['0 */4 * * *']), registryWith('0 */4 * * *'));
  assert.equal(tooSlow.length, 1, 'a recorded but too-slow cadence must still be refused');
  assert.match(tooSlow[0], /at least once every hour/);
  assert.match(tooSlow[0], /0 \*\/4/);

  const unrecorded = checkCompletion(workflowWith(['*/15 * * * *']), { jobs: [] });
  assert.equal(unrecorded.length, 1);
  assert.match(unrecorded[0], /has no single entry for/);

  // Drift and decay together report both, so neither hides the other.
  const both = checkCompletion(workflowWith(['0 */6 * * *']), registryWith('*/15 * * * *'));
  assert.equal(both.length, 2);
  assert.ok(both.some(m => /drifted from the registry/.test(m)));
  assert.ok(both.some(m => /at least once every hour/.test(m)));

  // The floor is opt-in: a job with no hourly obligation is only held to the registry.
  const withoutFloor = checkScheduledCadence({
    workflowText: workflowWith(['0 */4 * * *']),
    registry: registryWith('0 */4 * * *'),
    source: COMPLETION_WORKFLOW,
  });
  assert.deepEqual(withoutFloor, [], 'atLeastHourly must default to off');
});

test('a missing crons declaration is not the same as a declared-empty one', () => {
  // `crons = []` 는 "이 Worker 는 일부러 자기 크론을 갖지 않는다" 는 선언이고,
  // 줄이 아예 없는 것은 "모른다" 다. 둘을 같은 빈 배열로 뭉개면, 선언이 지워져도
  // "일부러 비웠다" 로 통과한다.
  assert.equal(tomlCrons('name = "x"\n'), null, 'no declaration at all');
  assert.equal(tomlCrons(''), null);
  assert.equal(tomlCrons(undefined), null);
  assert.deepEqual(tomlCrons('[triggers]\ncrons = []\n'), [], 'declared empty on purpose');
  assert.deepEqual(tomlCrons('crons = ["*/5 * * * *"]\n'), ['*/5 * * * *']);
  assert.deepEqual(tomlCrons('crons = ["0 * * * *", "30 * * * *"]\n'), ['0 * * * *', '30 * * * *']);
  assert.deepEqual(tomlCrons('  crons = [ "17 * * * *" ]\n'), ['17 * * * *'], 'whitespace is not meaning');
});

test('cron firing times honour every field, and refuse an unreadable cron', () => {
  // 2026-01-15 는 목요일(요일 4)·15일·1월이다.
  assert.equal(cronFiringTimes('* * * * *').length, 1440);
  assert.equal(cronFiringTimes('*/5 * * * *').length, 288);
  assert.equal(cronFiringTimes('17 18 * * *').length, 1);
  assert.equal(cronFiringTimes('* * * * 4').length, 1440, '목요일 크론은 기준일에 종일 돈다');
  assert.equal(cronFiringTimes('* * * * 0').length, 0, '일요일 크론은 기준일에 돌지 않는다');
  assert.equal(cronFiringTimes('* * 15 * *').length, 1440);
  assert.equal(cronFiringTimes('* * 20 * *').length, 0);
  assert.equal(cronFiringTimes('* * * 1 *').length, 1440);
  assert.equal(cronFiringTimes('* * * 3 *').length, 0);
  assert.equal(cronFiringTimes('@hourly'), null, 'an unreadable cron yields no times, not an empty day');
  assert.equal(cronFiringTimes('*/5 * * *'), null);
  // 다른 기준일을 주면 그 날로 판단한다.
  assert.equal(cronFiringTimes('* * * * 0', '2026-01-18').length, 1440, '2026-01-18 은 일요일');
});

test('gate reachability names what a cadence would silently kill', () => {
  const gates = {
    everyFive: { ko: '5분마다', due: date => date.getUTCMinutes() % 5 === 2 },
    onceADay: { ko: '하루 한 번', due: date => date.getUTCHours() === 18 && date.getUTCMinutes() === 17 },
  };
  assert.deepEqual(gatesUnreachableBy('* * * * *', gates), []);
  assert.deepEqual(gatesUnreachableBy('*/5 * * * *', gates).map(row => row.gate).sort(),
    ['everyFive', 'onceADay']);
  assert.deepEqual(gatesUnreachableBy('*/5 * * * *', gates)[0],
    { gate: 'everyFive', ko: '5분마다', cron: '*/5 * * * *' },
    'the report must carry the gate name, its Korean label and the cron blamed');
  assert.deepEqual(gatesUnreachableBy('@hourly', gates).map(row => row.gate), ['cron'],
    'an unreadable cron is refused, never silently reachable');
  assert.deepEqual(gateFiringsPerDay('* * * * *', gates), { everyFive: 288, onceADay: 1 });
  assert.deepEqual(gateFiringsPerDay('*/5 * * * *', gates), { everyFive: 0, onceADay: 0 });
  assert.deepEqual(gateFiringsPerDay('@hourly', gates), { everyFive: 0, onceADay: 0 });
  // due() 가 없는 항목은 도달 가능으로 넘기지 않는다.
  assert.deepEqual(gatesUnreachableBy('* * * * *', { broken: { ko: '망가진 조건' } }).map(row => row.gate),
    ['broken']);
});

test('the real completion workflow and registry satisfy the contract today', () => {
  const failures = checkCompletion(read(COMPLETION_WORKFLOW), JSON.parse(read(REGISTRY_PATH)));
  assert.deepEqual(failures, [], 'committed state must satisfy its own cadence contract');

  // The validator must get its cadence from this contract, not from a pinned
  // literal: a frozen cron string is what blocked the governor in the first place.
  const validator = read('scripts/validate-orchestrator-completion-reconciliation.mjs')
    .replace(/\/\/[^\n]*/g, '');
  assert.match(validator, /checkScheduledCadence\(/, 'the validator must call the cadence contract');
  assert.doesNotMatch(validator, /cron:\s*'[^']*'/, 'the validator must not pin a literal cron again');
  // The cadence it compares against must come from the registry file on disk,
  // not from a literal written beside the call.
  assert.match(validator, /SCHEDULED_JOBS_REGISTRY\s*=\s*'config\/scheduled-jobs-registry\.json'/);
  assert.match(validator, /registry:\s*JSON\.parse\(read\(SCHEDULED_JOBS_REGISTRY\)\)/,
    'the validator must read the registry rather than embed a cadence');
  assert.match(validator, /atLeastHourly:\s*true/, 'the completion reconciliation must keep its hourly floor');
});
