import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';

const workflow = await readFile(new URL('../.github/workflows/admin-availability-watch.yml', import.meta.url), 'utf8');

test('admin availability watch remains frequent but quota-aware', () => {
  assert.match(workflow, /cron: '\*\/15 \* \* \* \*'/);
  assert.match(workflow, /cloudflare-production-budget\.mjs/);
  assert.match(workflow, /post-deploy-canary\.mjs --scope=admin-monitor/);
  assert.match(workflow, /EKODI_CF_QUOTA_STATE/);
  assert.doesNotMatch(workflow, /probe_redirect/);
  assert.doesNotMatch(workflow, /for attempt in 1 2 3/);
});

test('the 15-minute cadence is an owner decision the Schedule Governor cannot undo', () => {
  // 2026-12-12 최고관리자: ekodi.kr 가용성 감시는 15분 주기를 유지한다. 30분으로
  // 늦추면 멈춤을 알아차리는 시간이 두 배가 되고, 그렇게 얻는 절감은 하루 48회뿐이다.
  //
  // 위 시험이 주기를 글자 그대로 못박는 것은, 그 주기가 우연이 아니라 기록된
  // 결정이기 때문이다. 다만 그것만으로는 결정이 지켜지지 않는다 — 조절기가
  // 사다리에 단을 하나 더 끼워 넣으면 다음 회차에 조용히 30분으로 내려간다.
  // 그래서 결정이 사는 자리를 여기서 지킨다: 사다리의 단은 하나뿐이어야 한다.
  // decideStep 은 마지막 단에서 어느 압력에서도 움직이지 않으므로, 단이 하나면
  // 조절기 관할 안에 있으면서도 영원히 늦춰지지 않는다. 관할 안에 두는 것은
  // test/scheduled-jobs-phase.test.mjs 의 천장 감시가 요구한다 — 천장까지 찬
  // 분에는 늦출 수단이 있는 작업만 있어야 한다.
  const policy = JSON.parse(readFileSync(new URL('../config/schedule-governor-policy.json', import.meta.url), 'utf8'));
  const SOURCE = '.github/workflows/admin-availability-watch.yml';
  const ladder = policy.ladders.find(entry => entry.source === SOURCE);
  assert.ok(ladder, SOURCE + ' must stay inside the governor ladders, not in fixed.examples');
  assert.deepEqual(ladder.steps, ['*/15 * * * *'],
    '가용성 감시 사다리에 단을 더하면 조절기가 다음 회차에 주기를 늦춘다. '
    + '최고관리자 결정(2026-12-12, 15분 유지)을 바꾸려면 그 결정부터 바꾸라.');
  assert.match(String(ladder.ownerDecision || ''), /최고관리자/,
    '한 단짜리 사다리는 그 이유를 스스로 설명해야 한다');

  // 그 한 단이 실제 워크플로와 등록부와 모두 일치해야 한다 — 셋이 어긋나면
  // 어느 것이 사실인지 알 수 없다.
  const registry = JSON.parse(readFileSync(new URL('../config/scheduled-jobs-registry.json', import.meta.url), 'utf8'));
  const entries = registry.jobs.filter(job => job.source === SOURCE);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].cron, ladder.steps[0], '등록부와 사다리가 어긋났다');
  assert.ok(workflow.includes("- cron: '" + ladder.steps[0] + "'"), '워크플로와 사다리가 어긋났다');
});

test('watch validates canonical Cloudflare attachment without generating user traffic', () => {
  assert.match(workflow, /workers\/domains\?service=shy-thunder-39a4/);
  assert.match(workflow, /hostname == "ekodi\.kr"/);
  assert.match(workflow, /Canonical ekodi\.kr Worker attachment verified through Cloudflare API/);
  assert.doesNotMatch(workflow, /cloudflare-dns\.com\/dns-query/);
  assert.doesNotMatch(workflow, /dns\.google\/resolve/);
});

test('quota warning and protection state become durable operational evidence', () => {
  assert.match(workflow, /Cloudflare Production quota guard alert/);
  assert.match(workflow, /steps\.quota\.outputs\.state != 'normal'/);
  assert.match(workflow, /steps\.quota\.outputs\.skip_nonessential/);
  assert.match(workflow, /gh issue list --state open/);
  assert.match(workflow, /gh issue comment/);
  assert.match(workflow, /gh issue create/);
  assert.match(workflow, /gh issue close/);
});

test('availability incident never adds a second production probe after circuit break', () => {
  assert.match(workflow, /Admin availability incident: canonical EKODI Admin/);
  assert.match(workflow, /circuit open: \$\{\{ steps\.canary\.outputs\.circuit_open \}\}/);
  assert.match(workflow, /deliberately performs no follow-up curl after 429\/Error 1027/);
  const incidentBlock = workflow.split('Open or update Admin availability incident without extra probes')[1] || '';
  assert.doesNotMatch(incidentBlock, /curl .*https:\/\/ekodi\.kr/);
});
