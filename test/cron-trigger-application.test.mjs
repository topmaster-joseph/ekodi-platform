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
const KNOWN_UNAPPLIED = Object.freeze({
  'wrangler.ai.release.toml': '2026-12-12: 라우트·커스텀 도메인 반영 영향 미확인 — 운영 라우팅 확인 후 적용 필요 (확인필요)',
  'wrangler.marketing-domains.toml': '2026-12-12: 같음 — 도메인 워커라 라우트 반영 영향이 특히 크다 (확인필요)',
  'wrangler.space.toml': '2026-12-12: 같음 (확인필요)',
});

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
    facts.set(config, {
      lanes: lanes.map(w => w.file),
      guarded: guarded.map(w => w.file),
      applies: applies.map(w => w.file),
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
    if (config in known) continue;                // 따로 지키는 알려진 미반영
    missing.push(config + ' (레인: ' + (fact.guarded || []).join(', ') + ')');
  }
  return missing;
}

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

test('the marketing publishing lane applies its cron and then checks production for it', () => {
  const lane = read('.github/workflows/deploy-marketing-publishing.yml');
  assert.match(lane, /triggers deploy --config wrangler\.marketing-publishing\.toml/,
    '보호 배포 뒤에 트리거를 반영해야 크론이 실제로 바뀐다');
  // 반영했다고 믿지 않고 운영에 직접 묻는다.
  assert.match(lane, /workers\/scripts\/ekodi-marketing-publishing-api\/schedules/,
    '운영 크론을 Cloudflare 에 직접 확인해야 한다');
  assert.match(lane, /운영 크론이 선언과 다릅니다/,
    '불일치는 조용히 지나가지 말고 레인을 실패시켜야 한다');
  // 적용 순서: 보호 배포 → 트리거 반영 → 운영 확인.
  const release = lane.indexOf('guarded-worker-release.mjs');
  const triggers = lane.indexOf('triggers deploy --config wrangler.marketing-publishing.toml');
  const verify = lane.indexOf('workers/scripts/ekodi-marketing-publishing-api/schedules');
  assert.ok(release > 0 && triggers > release && verify > triggers,
    '순서가 뒤바뀌면 반영 전 상태를 확인하게 된다');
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
  assert.equal(Object.keys(KNOWN_UNAPPLIED).length, 3,
    '반영되지 않는 설정의 수가 바뀌었다. 줄었으면 이 숫자를 줄이고, 늘었으면 왜 늘었는지 적어라.');
});
