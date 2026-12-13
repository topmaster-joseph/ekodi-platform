import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  compareTriggers,
  declaredTriggers,
  formatComparison,
  safeToApplyTriggers,
} from '../scripts/worker-trigger-drift.mjs';

const read = file => fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
const kinds = comparison => comparison.findings.map(finding => finding.kind).sort();

test('declared triggers are read per routes block, not smeared across the file', () => {
  const toml = `name = "ekodi-demo"
main = "demo.js"
workers_dev = true

[[routes]]
pattern = "a.example.test"
custom_domain = true

[[routes]]
pattern = "b.example.test"
zone_name = "example.test"

[triggers]
crons = ["*/5 * * * *", "0 3 * * *"]
`;
  const declared = declaredTriggers(toml);
  assert.equal(declared.name, 'ekodi-demo');
  assert.equal(declared.workersDev, true);
  assert.deepEqual(declared.crons, ['*/5 * * * *', '0 3 * * *']);
  assert.deepEqual(declared.routes.map(route => route.pattern), ['a.example.test', 'b.example.test']);
  // 두 번째 블록에는 custom_domain 이 없다. 블록 경계를 무시하면 첫 블록의 값이
  // 묻어나 둘 다 true 로 보인다.
  assert.deepEqual(declared.routes.map(route => route.customDomain), [true, false]);
  assert.deepEqual(declared.routes.map(route => route.zoneName), ['', 'example.test']);
});

test('a missing cron declaration is null, and a declared-empty one is an empty list', () => {
  assert.equal(declaredTriggers('name = "x"\n').crons, null, '선언 자체가 없음');
  assert.deepEqual(declaredTriggers('name = "x"\ncrons = []\n').crons, [], '일부러 비운 선언');
  assert.deepEqual(declaredTriggers('name = "x"\ncrons = ["17 * * * *"]\n').crons, ['17 * * * *']);
  // 라우트 선언이 없으면 빈 목록이고, pattern 없는 블록은 라우트가 아니다.
  assert.deepEqual(declaredTriggers('name = "x"\n').routes, []);
  assert.deepEqual(declaredTriggers('name = "x"\n[[routes]]\ncustom_domain = true\n').routes, []);
});

test('a cron that never reached production is named as such', () => {
  const declared = declaredTriggers('name = "w"\ncrons = ["*/5 * * * *"]\n');
  const comparison = compareTriggers({ declared, live: { crons: ['* * * * *'], routes: [] } });
  assert.equal(comparison.inSync, false);
  assert.deepEqual(kinds(comparison), ['cron_not_applied', 'cron_stale_in_production']);
  const notApplied = comparison.findings.find(f => f.kind === 'cron_not_applied');
  assert.deepEqual(notApplied.detail, ['*/5 * * * *']);
  const stale = comparison.findings.find(f => f.kind === 'cron_stale_in_production');
  assert.deepEqual(stale.detail, ['* * * * *']);
  // 이것이 2026-12-12 의 실제 상황이다: 선언은 5분, 운영은 1분.
  assert.deepEqual(comparison.declaredCrons, ['*/5 * * * *']);
  assert.deepEqual(comparison.liveCrons, ['* * * * *']);
});

test('matching crons and routes report nothing at all', () => {
  const declared = declaredTriggers('name = "w"\ncrons = ["*/5 * * * *"]\n[[routes]]\npattern = "w.example.test"\ncustom_domain = true\n');
  const comparison = compareTriggers({
    declared,
    live: { crons: ['*/5 * * * *'], routes: ['w.example.test'] },
  });
  assert.deepEqual(comparison.findings, []);
  assert.equal(comparison.inSync, true);
  assert.equal(safeToApplyTriggers(comparison), true);
  // 순서나 공백 차이는 불일치가 아니다.
  const reordered = compareTriggers({
    declared: declaredTriggers('name = "w"\ncrons = ["0 3 * * *", "*/5 * * * *"]\n'),
    live: { crons: [' */5 * * * * ', '0 3 * * *'], routes: [] },
  });
  assert.deepEqual(reordered.findings, []);
});

test('a route that exists only in production is the thing triggers deploy would remove', () => {
  const declared = declaredTriggers('name = "w"\ncrons = ["0 * * * *"]\n[[routes]]\npattern = "w.example.test"\ncustom_domain = true\n');
  const comparison = compareTriggers({
    declared,
    live: { crons: ['0 * * * *'], routes: ['w.example.test', 'legacy.example.test/*'] },
  });
  assert.deepEqual(kinds(comparison), ['route_only_in_production']);
  assert.deepEqual(comparison.findings[0].detail, ['legacy.example.test/*']);
  assert.equal(safeToApplyTriggers(comparison), false,
    '선언 밖의 라우트가 있으면 triggers deploy 는 그것을 떼어낸다 — 즉시 실행하면 안 된다');

  // 반대로 선언한 라우트가 아직 안 붙은 경우는 떼어낼 것이 없으므로 안전하다.
  const notAttached = compareTriggers({
    declared,
    live: { crons: ['0 * * * *'], routes: [] },
  });
  assert.deepEqual(kinds(notAttached), ['route_not_applied']);
  assert.equal(safeToApplyTriggers(notAttached), true);
});

test('a worker with no declared cron but a live one is reported, not ignored', () => {
  // wrangler.ai.release.toml 류: 선언에 라우트가 없다. 운영에 라우트가 있으면
  // triggers deploy 는 그것을 떼어낸다 — 위험의 방향이 반대다.
  const declared = declaredTriggers('name = "ekodi-ai-control"\nworkers_dev = true\n');
  assert.equal(declared.crons, null);
  const comparison = compareTriggers({
    declared,
    live: { crons: ['5 * * * *'], routes: ['example.test/ai/*'] },
  });
  assert.deepEqual(kinds(comparison), ['cron_stale_in_production', 'cron_undeclared', 'route_only_in_production']);
  assert.equal(safeToApplyTriggers(comparison), false);
});

test('the report names the worker, both sides, and whether applying now is safe', () => {
  const declared = declaredTriggers('name = "ekodi-space"\ncrons = ["10 18 * * *"]\n[[routes]]\npattern = "space.example.test"\ncustom_domain = true\n');
  const text = formatComparison(compareTriggers({
    declared,
    live: { crons: ['0 18 * * *'], routes: ['space.example.test', 'old.example.test'] },
  }));
  // 줄마다 따로 못 박는다. 같은 값이 여러 줄에 나타나므로, 전체 본문에서
  // 찾기만 하면 한 줄이 통째로 빠져도 다른 줄이 가려 준다 — 실제로 그렇게
  // 두 돌연변이를 놓쳤다.
  const lines = text.split('\n');
  const lineWith = prefix => lines.find(line => line.trim().startsWith(prefix)) || '';
  assert.match(lines[0], /^\[불일치\] ekodi-space$/);
  assert.match(lineWith('크론  선언:'), /10 18 \* \* \*/, '선언한 크론은 선언 줄에 있어야 한다');
  const liveCronLine = lines.find((line, i) => line.includes('운영:') && lines[i - 1]?.includes('크론  선언:'));
  assert.ok(liveCronLine, '크론 선언 바로 아래에 운영 줄이 있어야 한다');
  assert.match(liveCronLine, /0 18 \* \* \*/, '운영 크론은 그 운영 줄에 있어야 한다');
  // 발견은 여러 개다(크론 둘, 라우트 하나). 떼어질 라우트를 이름으로 적은
  // 바로 그 줄을 찾아, 그 줄이 종류까지 밝히는지 본다.
  const removalLine = lines.find(line => line.trim().startsWith('→') && line.includes('old.example.test'));
  assert.ok(removalLine, '떼어질 라우트를 이름으로 적은 발견 줄이 있어야 한다');
  assert.match(removalLine, /route_only_in_production/, '그 줄이 어떤 종류의 발견인지 밝혀야 한다');
  assert.ok(lineWith('→').includes('cron'), '크론 발견도 자기 줄을 가져야 한다');
  assert.match(text, /안전: 아니오/);

  const clean = formatComparison(compareTriggers({
    declared,
    live: { crons: ['10 18 * * *'], routes: ['space.example.test'] },
  }));
  assert.match(clean, /\[일치\] ekodi-space/);
  assert.doesNotMatch(clean, /안전:/, '일치하면 안전 여부를 말할 필요가 없다');
});

test('the audit is dispatch-driven, read-only, and never writes to Cloudflare', () => {
  const workflow = read('.github/workflows/worker-trigger-drift-audit.yml');
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /^\s{2}schedule:/m,
    '예약 발동은 이 저장소에서 선언의 약 9% 만 실행된다 — 감사가 조용히 쉬게 된다');
  assert.match(workflow, /contents: read/);
  assert.doesNotMatch(workflow, /contents:\s*write/);

  const runner = read('scripts/audit-worker-trigger-drift.mjs');
  // 읽기 전용임을 코드로 지킨다: 쓰기 메서드가 들어오면 막는다.
  assert.doesNotMatch(runner.replace(/\/\/[^\n]*/g, ''), /method:\s*['"](POST|PUT|PATCH|DELETE)['"]/i,
    '이 감사는 Cloudflare 에 쓰기 요청을 보내지 않는다');
  assert.doesNotMatch(runner, /triggers['"]?,\s*['"]deploy/, '감사는 반영하지 않는다 — 보기만 한다');
});

test('every cron-bearing wrangler config can be parsed by the audit', () => {
  // 조사기가 읽지 못하는 설정이 하나라도 있으면, 그 워커는 감사에서 조용히 빠진다.
  const configs = fs.readdirSync('.')
    .filter(name => /^wrangler.*\.toml$/.test(name))
    .filter(name => /^\s*crons\s*=\s*\[\s*"/m.test(read(name)));
  assert.ok(configs.length >= 10, '크론 설정을 찾지 못했다 (찾음: ' + configs.length + ')');
  for (const config of configs) {
    const declared = declaredTriggers(read(config));
    assert.ok(declared.name, config + ': name 을 읽지 못했다');
    assert.ok(Array.isArray(declared.crons) && declared.crons.length > 0,
      config + ': 크론을 읽지 못했다');
    for (const cron of declared.crons) {
      assert.equal(cron.trim().split(/\s+/).length, 5, config + ': 5개 필드 크론이어야 한다 — ' + cron);
    }
  }
});
