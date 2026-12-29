import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// CRON-TRIGGER-APPLY-001
//
// `scripts/guarded-worker-release.mjs` promotes a Worker with `versions upload`
// + `versions deploy`. That path does NOT apply triggers, and Wrangler says so
// in the release log itself:
//
//   Changes to triggers (routes, custom domains, cron schedules, etc) must be
//   applied with the command wrangler triggers deploy
//
// Only a plain `wrangler deploy` applies them, and the guarded path uses that
// solely to bootstrap a Worker that does not exist yet. So a cron edited in a
// guarded-release config changes nothing in production unless its lane also
// runs `wrangler triggers deploy` for that same config.
//
// 2026-12-12: the marketing publishing cadence went 1분 → 5분 in the repo, the
// release lane reported success, the health check passed — and the cron in
// Cloudflare stayed at one minute. Nothing failed. That is the failure mode
// this file exists to make loud.

const WORKFLOW_DIR = '.github/workflows';
const read = file => fs.readFileSync(file, 'utf8').replace(/^﻿/, '');

// Configs that declare a cron, are promoted through the guarded (versions-based)
// release, and still have no `triggers deploy` in their lane. Each line is a
// Worker whose cron cannot currently be changed from this repository. They are
// listed rather than hidden: adding to this list is how the defect spreads, and
// removing a line is the fix. Not fixed here because `triggers deploy` also
// reconciles routes and custom domains, so each one needs its live routing
// looked at first — which a sandboxed session cannot see (확인필요).
const KNOWN_UNAPPLIED = Object.freeze({});

// 트리거를 통째로 맞추는 대신 '일정만' 넣는 레인. `wrangler triggers deploy` 는
// 라우트까지 함께 맞추는데, 라우트를 일부러 선언하지 않는 설정에서는 그것이
// 운영에 붙은 호스트를 떼어낸다. 그런 경우 Cloudflare 의 schedules 엔드포인트로
// 일정만 PUT 한다 — 라우팅은 건드리지 않는다.
const SCHEDULE_ONLY_LANES = Object.freeze([
  Object.freeze({
    config: 'wrangler.ai.release.toml',
    lane: '.github/workflows/deploy-ai-control.yml',
    worker: 'ekodi-ai-control',
    why: '2026-12-13: 이 설정은 라우트를 일부러 선언하지 않는다(레인이 그 부재를 단언한다). 사용자 트래픽은 apex 경로와 서비스 바인딩으로 들어오고, 운영에 붙은 선언 밖 호스트를 어떻게 할지는 별도의 정책 결정이다.',
  }),
]);

function listWorkflows() {
  return fs.readdirSync(WORKFLOW_DIR)
    .filter(name => name.endsWith('.yml') || name.endsWith('.yaml'))
    .map(name => path.join(WORKFLOW_DIR, name));
}

function cronBearingConfigs() {
  const found = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/^wrangler.*\.toml$/.test(entry.name) && /^\s*crons\s*=\s*\[\s*"/m.test(read(full))) {
        found.push(full.replace(/^\.\//, ''));
      }
    }
  };
  walk('.');
  return found.sort();
}

// A config is "guard-released" when some lane both promotes it through
// guarded-worker-release.mjs and names that config. Derived from the workflows,
// never listed by hand, so a new lane is covered the day it is added.
function releaseFacts() {
  const workflows = listWorkflows().map(file => ({ file, text: read(file) }));
  const facts = new Map();
  for (const config of cronBearingConfigs()) {
    const lanes = workflows.filter(w => w.text.includes('--config ' + config));
    const guarded = lanes.filter(w => w.text.includes('guarded-worker-release.mjs'));
    const applies = lanes.filter(w => w.text.includes('triggers deploy --config ' + config));
    // 일정만 넣는 길: 그 설정의 워커 이름으로 schedules 엔드포인트에 PUT 한다.
    const scheduleOnly = SCHEDULE_ONLY_LANES.filter(entry => entry.config === config);
    const schedulesOnly = workflows.filter(w => scheduleOnly.some(entry =>
      w.file === entry.lane
      && w.text.includes('-X PUT')
      && w.text.includes('workers/scripts/' + entry.worker + '/schedules')));
    facts.set(config, {
      lanes: lanes.map(w => w.file),
      guarded: guarded.map(w => w.file),
      applies: applies.map(w => w.file),
      schedulesOnly: schedulesOnly.map(w => w.file),
    });
  }
  return facts;
}

// 규칙 자체. 저장소 상태와 분리해 둔다 — 아래 단위 시험이 꾸며낸 입력으로 이
// 함수를 직접 검증하므로, 규칙이 조용히 비어도(모두 건너뛰거나 모두 통과하도록
// 바뀌어도) 반드시 드러난다.
export function missingTriggerApplication(facts, known = {}) {
  const missing = [];
  for (const [config, fact] of facts) {
    if (!(fact.guarded || []).length) continue;   // 평범한 wrangler deploy 는 트리거를 함께 적용한다
    if ((fact.applies || []).length) continue;    // 제대로 적용하는 레인
    if ((fact.schedulesOnly || []).length) continue; // 일정만 넣는 레인 (라우트 보존)
    if (config in known) continue;                // 따로 지키는 알려진 미반영
    missing.push(config + ' (레인: ' + (fact.guarded || []).join(', ') + ')');
  }
  return missing;
}

// 레인 안에서 세 단계가 올바른 차례인지. 순서가 뒤바뀌면 반영 전 상태를
// 확인하게 되거나, 배포가 반영을 덮어쓴다. 저장소 상태와 분리해 둔다 — 실제
// 레인이 올바른 순서라서, 이 검사가 죽어도 아무 일도 일어나지 않기 때문이다.
export function triggerStepOrder(laneText, { config, worker }) {
  const text = String(laneText ?? '');
  const release = text.indexOf('guarded-worker-release.mjs');
  const triggers = text.indexOf('triggers deploy --config ' + config);
  const verify = worker ? text.indexOf('workers/scripts/' + worker + '/schedules') : -1;
  const problems = [];
  if (release < 0) problems.push('release_missing');
  if (triggers < 0) problems.push('triggers_missing');
  if (release >= 0 && triggers >= 0 && triggers < release) problems.push('triggers_before_release');
  if (worker) {
    if (verify < 0) problems.push('verify_missing');
    else if (triggers >= 0 && verify < triggers) problems.push('verify_before_triggers');
  }
  return Object.freeze({ release, triggers, verify, problems: Object.freeze(problems) });
}

test('the step-order rule catches a lane whose phases are in the wrong order', () => {
  const ids = { config: 'wrangler.demo.toml', worker: 'ekodi-demo' };
  const right = [
    'node scripts/guarded-worker-release.mjs --manifest x',
    'wrangler triggers deploy --config wrangler.demo.toml',
    'curl .../workers/scripts/ekodi-demo/schedules',
  ].join('\n');
  assert.deepEqual(triggerStepOrder(right, ids).problems, []);

  const verifyFirst = [
    'node scripts/guarded-worker-release.mjs --manifest x',
    'curl .../workers/scripts/ekodi-demo/schedules',
    'wrangler triggers deploy --config wrangler.demo.toml',
  ].join('\n');
  assert.deepEqual(triggerStepOrder(verifyFirst, ids).problems, ['verify_before_triggers'],
    '확인이 반영보다 앞서면 반영 전 상태를 보게 된다');

  const triggersFirst = [
    'wrangler triggers deploy --config wrangler.demo.toml',
    'node scripts/guarded-worker-release.mjs --manifest x',
    'curl .../workers/scripts/ekodi-demo/schedules',
  ].join('\n');
  assert.deepEqual(triggerStepOrder(triggersFirst, ids).problems, ['triggers_before_release'],
    '반영이 배포보다 앞서면 배포가 다시 덮어쓴다');

  assert.deepEqual(triggerStepOrder('nothing here', ids).problems,
    ['release_missing', 'triggers_missing', 'verify_missing']);
  // worker 를 주지 않으면 확인 단계는 보지 않는다 (아직 되묻지 않는 레인).
  assert.deepEqual(triggerStepOrder(
    'node scripts/guarded-worker-release.mjs\nwrangler triggers deploy --config wrangler.demo.toml',
    { config: 'wrangler.demo.toml' }).problems, []);
});

test('the rule itself: a guarded cron config without triggers deploy is reported', () => {
  const fact = (guarded, applies) => ({ guarded, applies, lanes: [...guarded, ...applies] });
  const facts = new Map([
    ['a.toml', fact(['lane-a.yml'], [])],            // 보호 배포, 반영 없음 → 보고
    ['b.toml', fact(['lane-b.yml'], ['lane-b.yml'])], // 보호 배포, 반영 있음 → 통과
    ['c.toml', fact([], [])],                         // 평범한 deploy → 통과
    ['d.toml', fact(['lane-d.yml'], [])],            // 보호 배포, 반영 없음 → 보고
  ]);
  assert.deepEqual(missingTriggerApplication(facts), [
    'a.toml (레인: lane-a.yml)',
    'd.toml (레인: lane-d.yml)',
  ], '보호 배포에 반영이 없는 설정만, 레인 이름과 함께 보고해야 한다');

  // 알려진 미반영만 면제되고, 다른 것은 그대로 보고된다.
  assert.deepEqual(missingTriggerApplication(facts, { 'a.toml': '이유' }),
    ['d.toml (레인: lane-d.yml)']);
  assert.deepEqual(missingTriggerApplication(facts, { 'a.toml': 'x', 'd.toml': 'y' }), []);

  // 빈 입력이 '문제 없음' 으로 보이지 않도록, 아래 조사 시험이 facts 가 비지
  // 않음을 따로 지킨다. 규칙 자체는 빈 입력에 빈 결과를 낸다.
  assert.deepEqual(missingTriggerApplication(new Map()), []);
  // 한쪽만 있는 경우도 분명히 갈린다.
  assert.deepEqual(missingTriggerApplication(new Map([['e.toml', fact(['l.yml'], ['l.yml'])]])), []);
  assert.deepEqual(missingTriggerApplication(new Map([['f.toml', fact(['l.yml'], [])]])),
    ['f.toml (레인: l.yml)']);
});

test('the guarded release really does not apply triggers — this is why the rule exists', () => {
  const guarded = read('scripts/guarded-worker-release.mjs');
  assert.match(guarded, /'versions',\s*'upload'/, 'the guarded release promotes via versions upload');
  assert.match(guarded, /'versions',\s*'deploy'/, 'and versions deploy');
  assert.doesNotMatch(guarded, /'triggers',\s*'deploy'/,
    '이 스크립트가 직접 triggers deploy 를 하게 되면 이 시험의 전제가 바뀐다 — 그때는 레인별 요구를 거두어라');
});

test('every cron-bearing config promoted through the guarded release applies its triggers', () => {
  const facts = releaseFacts();
  assert.ok(facts.size > 0, 'cron 을 선언한 wrangler 설정을 하나도 찾지 못했다 — 조사가 깨진 것이다');

  // 조사가 조용히 일부만 찾아내면 위의 규칙은 '문제 없음' 으로 통과한다. 그래서
  // 조사가 실제로 세 종류를 모두 구별해 내는지 먼저 확인한다 — 보호 배포를 쓰는
  // 설정, 그중 트리거를 반영하는 설정, 평범한 deploy 를 쓰는 설정.
  const guarded = [...facts].filter(([, f]) => f.guarded.length).map(([c]) => c);
  const appliers = [...facts].filter(([, f]) => f.guarded.length && f.applies.length).map(([c]) => c);
  const plain = [...facts].filter(([, f]) => !f.guarded.length).map(([c]) => c);
  assert.ok(guarded.length >= 4, '보호 배포를 쓰는 크론 설정을 찾지 못했다 (찾음: ' + guarded.join(', ') + ')');
  assert.ok(appliers.length >= 1, '트리거를 제대로 반영하는 레인을 하나도 찾지 못했다 — 조사가 깨진 것이다');
  assert.ok(plain.length >= 1, '평범한 deploy 를 쓰는 크론 설정을 하나도 찾지 못했다 — 조사가 깨진 것이다');
  assert.ok(appliers.includes('wrangler.marketing-publishing.toml'),
    '발행 설정은 트리거를 반영하는 쪽에 있어야 한다');

  const missing = missingTriggerApplication(facts, KNOWN_UNAPPLIED);
  assert.deepEqual(missing, [],
    '다음 설정의 크론은 저장소에서 바꿔도 운영에 반영되지 않는다. 해당 레인에 '
    + '`wrangler triggers deploy --config <설정>` 을 더하거나, 고칠 수 없는 이유를 '
    + 'KNOWN_UNAPPLIED 에 적어라:\n  ' + missing.join('\n  '));
});

// 트리거를 반영하도록 고친 레인들. 설정 → 레인 → 운영 워커 이름.
// 늘어날 때마다 여기에 한 줄 더한다 — 고친 레인이 조용히 되돌아가지 않도록.
const APPLIER_LANES = Object.freeze([
  Object.freeze({
    config: 'wrangler.marketing-publishing.toml',
    lane: '.github/workflows/deploy-marketing-publishing.yml',
    worker: 'ekodi-marketing-publishing-api',
    verifiesProduction: true,
  }),
  Object.freeze({
    config: 'wrangler.space.toml',
    lane: '.github/workflows/deploy-space.yml',
    worker: 'ekodi-space',
    verifiesProduction: true,
  }),
  Object.freeze({
    config: 'wrangler.marketing-domains.toml',
    lane: '.github/workflows/deploy-marketing-domain-api.yml',
    worker: 'ekodi-marketing-domain-api',
    verifiesProduction: true,
  }),
  Object.freeze({
    config: 'wrangler.bible.toml',
    lane: '.github/workflows/deploy-bible.yml',
    worker: 'ekodi-bible-conversation',
    verifiesProduction: true,
  }),
  // 아래 둘은 처음부터 triggers deploy 를 하고 있었다. 다만 반영 뒤 운영에
  // 직접 묻지는 않는다 — "배포 성공" 과 "트리거 반영" 이 다르다는 것을 오늘
  // 확인했으므로 이것도 빈 자리다. 숨기지 않고 적어 둔다.
  Object.freeze({
    config: 'wrangler.api.toml',
    lane: '.github/workflows/deploy-control-api.yml',
    worker: 'ekodi-auth-api',
    verifiesProduction: false,
    note: '2026-12-13: 트리거는 반영하지만 운영 크론을 되묻지 않는다 (확인필요)',
  }),
  Object.freeze({
    config: 'wrangler.publishing.toml',
    lane: '.github/workflows/deploy-publishing.yml',
    worker: 'ekodi-publishing',
    verifiesProduction: false,
    note: '2026-12-13: 같음 (확인필요)',
  }),
]);

test('each lane that applies triggers does it after the release, in that order', () => {
  for (const entry of APPLIER_LANES) {
    const lane = read(entry.lane);
    assert.match(lane, new RegExp('triggers deploy --config ' + entry.config.replace(/\./g, '\\.')),
      entry.lane + ': 보호 배포 뒤에 트리거를 반영해야 크론이 실제로 바뀐다');
    assert.deepEqual(triggerStepOrder(lane, { config: entry.config }).problems, [],
      entry.lane + ': 배포 → 반영 차례가 지켜져야 한다');
  }
});

test('a lane that claims to verify production really asks Cloudflare, and fails on mismatch', () => {
  for (const entry of APPLIER_LANES.filter(row => row.verifiesProduction)) {
    const lane = read(entry.lane);
    assert.ok(lane.includes('workers/scripts/' + entry.worker + '/schedules'),
      entry.lane + ': 운영 크론을 Cloudflare 에 직접 확인해야 한다');
    assert.match(lane, /운영 크론이 선언과 다릅니다/,
      entry.lane + ': 불일치는 조용히 지나가지 말고 레인을 실패시켜야 한다');
    assert.deepEqual(triggerStepOrder(lane, { config: entry.config, worker: entry.worker }).problems, [],
      entry.lane + ': 배포 → 반영 → 확인 차례가 지켜져야 한다');
  }
  // 아직 되묻지 않는 레인은 이유를 달고 있어야 한다 — 조용한 빈 자리는 안 된다.
  for (const entry of APPLIER_LANES.filter(row => !row.verifiesProduction)) {
    assert.match(String(entry.note || ''), /확인필요/,
      entry.lane + ': 운영 확인이 없는 이유를 적어야 한다');
    assert.ok(!read(entry.lane).includes('workers/scripts/' + entry.worker + '/schedules'),
      entry.lane + ': 이제 운영을 되묻는다 — verifiesProduction 을 true 로 바꾸라');
  }
  assert.equal(APPLIER_LANES.filter(row => row.verifiesProduction).length, 4,
    '운영을 되묻는 레인의 수가 바뀌었다. 늘었으면 이 숫자를 늘려라 — 그것이 좁혀지는 길이다.');
});

test('the fixed lanes are exactly the configs no longer on the unapplied list', () => {
  // 목록에서 뺐는데 레인은 고치지 않으면, 결함이 기록에서만 사라진다.
  const facts = releaseFacts();
  const guarded = [...facts].filter(([, fact]) => fact.guarded.length).map(([config]) => config);
  // 반영하는 설정은 손으로 적지 않고 워크플로에서 센다 — 원래부터 옳던 레인
  // (wrangler.api.toml, wrangler.publishing.toml)도 함께 잡히도록.
  const applying = [...facts]
    .filter(([, fact]) => fact.guarded.length && fact.applies.length)
    .map(([config]) => config);
  const scheduleOnly = [...facts]
    .filter(([, fact]) => fact.guarded.length && fact.schedulesOnly.length)
    .map(([config]) => config);
  const stillListed = Object.keys(KNOWN_UNAPPLIED);
  assert.deepEqual(guarded.sort(), [...applying, ...scheduleOnly, ...stillListed].sort(),
    '보호 배포를 쓰는 크론 설정은 트리거를 반영하거나, 일정만 넣거나, 목록에 있어야 한다');
  assert.deepEqual(scheduleOnly.sort(), SCHEDULE_ONLY_LANES.map(e => e.config).sort(),
    'SCHEDULE_ONLY_LANES 가 실제로 일정만 넣는 설정 전체와 일치해야 한다');

  // 이번에 고친 레인들이 정말 '반영하는 쪽' 으로 세어지는지, 그리고 목록에서
  // 빠졌는지. 목록에서만 빼고 레인은 안 고치면 결함이 기록에서만 사라진다.
  // APPLIER_LANES 는 '반영하는 설정' 전체여야 한다. 한 줄만 빠져도 그 레인의
  // 단언이 통째로 사라지므로, 손으로 적은 목록을 계산된 집합과 맞대어 본다.
  assert.deepEqual(APPLIER_LANES.map(entry => entry.config).sort(), applying.sort(),
    'APPLIER_LANES 가 트리거를 반영하는 설정 전체와 일치해야 한다 — 빠진 줄은 사라진 단언이다');
  for (const { config } of APPLIER_LANES) {
    assert.ok(!(config in KNOWN_UNAPPLIED), config + ' 는 반영하므로 목록에 있으면 안 된다');
  }
});

test('the known-unapplied list is exactly what it claims, and every line carries a reason', () => {
  const facts = releaseFacts();
  for (const [config, reason] of Object.entries(KNOWN_UNAPPLIED)) {
    const fact = facts.get(config);
    assert.ok(fact, config + ' 가 더 이상 크론을 선언하지 않는다 — KNOWN_UNAPPLIED 에서 지워라');
    assert.ok(fact.guarded.length > 0,
      config + ' 가 더 이상 보호 배포를 쓰지 않는다 — KNOWN_UNAPPLIED 에서 지워라');
    assert.equal(fact.applies.length, 0,
      config + ' 는 이제 트리거를 반영한다 — KNOWN_UNAPPLIED 에서 지워라 (고쳐졌다)');
    assert.match(reason, /확인필요/,
      config + ' 의 이유에는 무엇이 미확인인지 적혀 있어야 한다');
    assert.ok(reason.length > 20, config + ' 의 이유가 너무 짧다');
  }
  // 목록이 늘어나는 것은 결함이 퍼지는 것이다. 숫자를 기록해 둔다.
  assert.equal(Object.keys(KNOWN_UNAPPLIED).length, 0,
    '반영되지 않는 설정이 다시 생겼다. 고치거나, 왜 못 고치는지 이유를 적어라.');
});

test('a schedule-only lane sets the schedule without touching routes, and then checks production', () => {
  for (const entry of SCHEDULE_ONLY_LANES) {
    const lane = read(entry.lane);
    assert.ok(lane.includes('workers/scripts/' + entry.worker + '/schedules'),
      entry.lane + ': schedules 엔드포인트를 써야 한다');
    assert.match(lane, /-X PUT/, entry.lane + ': 일정을 실제로 넣어야 한다');
    // 라우트를 함께 맞추면 선언 밖 호스트가 떼어진다 — 이 레인에서는 금지다.
    assert.ok(!lane.includes('triggers deploy --config ' + entry.config),
      entry.lane + ': triggers deploy 를 쓰면 라우트까지 맞춰 선언 밖 호스트가 떼어진다');
    // 넣었다고 믿지 않고 되묻는다.
    assert.match(lane, /운영 크론이 선언과 다릅니다/,
      entry.lane + ': 불일치는 조용히 지나가지 말고 레인을 실패시켜야 한다');
    const put = lane.indexOf('-X PUT');
    const verify = lane.lastIndexOf('workers/scripts/' + entry.worker + '/schedules');
    assert.ok(put > 0 && verify > put, entry.lane + ': 확인이 반영보다 앞서면 반영 전 상태를 보게 된다');
    assert.ok(String(entry.why || '').length > 40, entry.config + ': 왜 일정만 넣는지 적어야 한다');
  }
});

test('nothing is left on the unapplied list', () => {
  // 2026-12-13 세 개에서 0 개가 되었다. 다시 늘면 그 이유를 적어야 한다.
  assert.deepEqual(Object.keys(KNOWN_UNAPPLIED), [],
    '반영되지 않는 설정이 다시 생겼다. 고치거나, 왜 못 고치는지 이유를 적어라.');
});
