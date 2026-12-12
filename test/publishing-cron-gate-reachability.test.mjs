import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SCHEDULED_GATES } from '../marketing-publishing-worker.js';
import { gateFiringsPerDay, gatesUnreachableBy, tomlCrons } from '../scripts/scheduled-cadence-contract.mjs';

// PUBLISHING-GATE-REACH-001
//
// 발행 워커는 공용 크론 하나만 타고, 주기 작업마다 '분' 조건으로 스스로 솎아낸다.
// 크론 주기와 그 조건은 서로 맞물려 있는데, 어긋나도 아무 오류가 나지 않는다 —
// 작업이 그냥 영원히 돌지 않는다. 2026-12-12 조절기가 1분 → 5분으로 줄이려 했을
// 때 바로 그 일이 일어났고, 그때까지의 방어는 `crons = ["* * * * *"]` 를 글자
// 그대로 요구하는 것이어서 주기 자체를 얼려 버렸다.
//
// 여기서는 주기를 얼리지 않는다. 설정된 크론으로 하루(1440분)를 실제로 돌려,
// 모든 조건이 정말 발동하는지 대조한다. 주기는 바뀌어도 되고, 조용히 죽는 것만
// 막는다.

const WRANGLER = 'wrangler.marketing-publishing.toml';
const read = file => fs.readFileSync(file, 'utf8').replace(/^﻿/, '');

// 기록된 사실. 조건을 더하거나 빼면 여기서 눈에 띈다 — 숫자가 아니라 이름을
// 적어 두므로, 무엇이 늘고 무엇이 사라졌는지 바로 보인다.
const RECORDED_GATES = ['youtubeImports', 'growthCycle', 'tokenHealth'];

test('the publishing worker rides exactly one shared cron — no gate gets a worker of its own', () => {
  const crons = tomlCrons(read(WRANGLER));
  assert.ok(Array.isArray(crons), WRANGLER + ' must declare a crons array');
  assert.equal(crons.length, 1, 'one shared publishing cron, not one per task');
  assert.deepEqual(tomlCrons(read('wrangler.marketing-growth.toml')), [],
    'the Growth worker must own no cron of its own and ride this one');
});

test('every scheduled gate is reachable by the cron that is actually configured', () => {
  const [cron] = tomlCrons(read(WRANGLER));
  const missed = gatesUnreachableBy(cron, SCHEDULED_GATES);
  assert.deepEqual(missed, [],
    '설정된 크론 "' + cron + '" 으로는 다음 주기 작업이 한 번도 발동하지 않는다: '
    + missed.map(m => m.ko + '(' + m.gate + ')').join(', ')
    + ' — 크론을 바꾸려면 marketing-publishing-worker.js 의 SCHEDULED_GATES 조건도 함께 맞춰야 한다.');
});

test('the gate table is the recorded set, so adding or losing one is visible', () => {
  assert.deepEqual(Object.keys(SCHEDULED_GATES).sort(), [...RECORDED_GATES].sort(),
    '주기 작업 조건이 바뀌었다. 더했거나 뺐으면 RECORDED_GATES 를 고치고 이유를 남기고, '
    + '그런 적이 없다면 조건이 사라진 것이다.');
  for (const [name, gate] of Object.entries(SCHEDULED_GATES)) {
    assert.equal(typeof gate.due, 'function', name + ' must expose its own due() predicate');
    assert.equal(typeof gate.ko, 'string', name + ' must carry a Korean name for the failure message');
    assert.ok(gate.ko.length > 0);
  }
});

test('a cadence that silently kills a gate is refused, and the gate is named', () => {
  // 2026-12-12 기준: 조절기가 제안한 5분 주기에서 분 17(토큰 점검)과 분%5===2
  // (YouTube)가 모두 영원히 발동하지 않았다. 그래서 주기를 5분으로 내리면서 두
  // 조건을 5의 배수로 함께 옮겼다. 지금 */5 는 아무것도 죽이지 않아야 한다 —
  // 그 이동이 되돌려지면 여기서 드러난다.
  assert.deepEqual(gatesUnreachableBy('*/5 * * * *', SCHEDULED_GATES), [],
    '5분 주기에서 모든 조건이 발동해야 한다 — 조건이 5의 배수에서 벗어났다');
  assert.deepEqual(gateFiringsPerDay('*/5 * * * *', SCHEDULED_GATES),
    { youtubeImports: 288, growthCycle: 72, tokenHealth: 1 });

  // 7분 주기는 분 0,7,14… 를 찍는다. YouTube(0,35)는 살아남고 나머지는 죽는다.
  const sevenMinute = gatesUnreachableBy('*/7 * * * *', SCHEDULED_GATES);
  assert.deepEqual(sevenMinute.map(m => m.gate).sort(), ['growthCycle', 'tokenHealth'],
    '*/7 must be reported as killing exactly those two gates');
  assert.ok(sevenMinute.every(m => m.ko && m.cron === '*/7 * * * *'));

  // 20분 주기는 성장 주기와 토큰 점검을 죽인다(분 5,25,45 와 15 가 20의 배수가 아니다).
  assert.deepEqual(gatesUnreachableBy('*/20 * * * *', SCHEDULED_GATES).map(m => m.gate).sort(),
    ['growthCycle', 'tokenHealth']);
  assert.equal(gateFiringsPerDay('*/20 * * * *', SCHEDULED_GATES).growthCycle, 0);

  // 1분 주기로 되돌려도 모든 조건은 살아 있다 — 조건이 주기에 끌려다니지 않는다.
  assert.deepEqual(gatesUnreachableBy('* * * * *', SCHEDULED_GATES), []);
  assert.deepEqual(gateFiringsPerDay('* * * * *', SCHEDULED_GATES),
    { youtubeImports: 288, growthCycle: 72, tokenHealth: 1 },
    '1분 주기에서도 발동 횟수는 같아야 한다 — 조건이 빈도를 정하고 크론은 기회만 준다');

  // 분만 보고 요일·일·월을 흘려보내면, 어떤 날에는 한 번도 돌지 않는 크론이
  // 멀쩡해 보인다. 기준일(2026-01-15)은 목요일·15일·1월이다.
  const all = ['growthCycle', 'tokenHealth', 'youtubeImports'];
  assert.deepEqual(gatesUnreachableBy('* * * * 0', SCHEDULED_GATES).map(m => m.gate).sort(), all,
    '일요일에만 도는 크론은 목요일에 아무것도 발동하지 않는다');
  assert.deepEqual(gatesUnreachableBy('* * 20 * *', SCHEDULED_GATES).map(m => m.gate).sort(), all,
    '매월 20일에만 도는 크론은 15일에 아무것도 발동하지 않는다');
  assert.deepEqual(gatesUnreachableBy('* * * 3 *', SCHEDULED_GATES).map(m => m.gate).sort(), all,
    '3월에만 도는 크론은 1월에 아무것도 발동하지 않는다');
  // 반대로 기준일에 해당하는 제한은 정상 통과해야 한다 — 거짓 경보가 아니다.
  assert.deepEqual(gatesUnreachableBy('* * * * 4', SCHEDULED_GATES), [], '목요일 크론은 기준일에 돈다');
  assert.deepEqual(gatesUnreachableBy('* * 15 * *', SCHEDULED_GATES), [], '15일 크론은 기준일에 돈다');
  assert.deepEqual(gatesUnreachableBy('* * * 1 *', SCHEDULED_GATES), [], '1월 크론은 기준일에 돈다');

  // 시간을 좁히면 하루 중 한 번도 발동하지 않는 조건이 생긴다.
  assert.deepEqual(gatesUnreachableBy('*/1 0-5 * * *', SCHEDULED_GATES).map(m => m.gate), ['tokenHealth'],
    'token health targets 18:17 UTC, so an overnight-only cron never reaches it');

  // 읽을 수 없는 크론은 통과가 아니라 거부다.
  assert.deepEqual(gatesUnreachableBy('@hourly', SCHEDULED_GATES).map(m => m.gate), ['cron']);
  assert.deepEqual(gatesUnreachableBy('', SCHEDULED_GATES).map(m => m.gate), ['cron']);
});

test('every cadence the Schedule Governor is allowed to choose keeps all gates alive', () => {
  // 조절기는 config/schedule-governor-policy.json 의 사다리 안에서만 주기를
  // 바꾼다. 그 사다리의 모든 단이 지금의 조건들로 안전해야, 조절기가 어느 단을
  // 골라도 주기 작업이 조용히 죽지 않는다. 사다리에 단을 더하면 여기서 걸린다.
  const policy = JSON.parse(read('config/schedule-governor-policy.json'));
  const ladder = policy.ladders.find(entry => entry.source === WRANGLER);
  assert.ok(ladder, WRANGLER + ' must stay under the Schedule Governor');
  assert.ok(ladder.steps.length >= 1);
  for (const step of ladder.steps) {
    assert.deepEqual(gatesUnreachableBy(step, SCHEDULED_GATES), [],
      '조절기가 고를 수 있는 주기 "' + step + '" 에서 발동하지 않는 조건이 있다');
  }
  // 그리고 사다리의 기준(첫 단)이 실제 설정과 같아야 한다.
  assert.equal(tomlCrons(read(WRANGLER))[0], ladder.steps[0],
    '설정된 크론은 사다리의 기준 단이어야 한다');
});

test('the currently configured cron reaches each gate this many times a day', () => {
  const [cron] = tomlCrons(read(WRANGLER));
  // 기록된 사실이지, 주기의 천장이나 바닥이 아니다. 주기를 줄이면 이 숫자가
  // 함께 줄고, 그때 줄어든 양을 눈으로 보고 결정하게 된다.
  assert.deepEqual(gateFiringsPerDay(cron, SCHEDULED_GATES), { youtubeImports: 288, growthCycle: 72, tokenHealth: 1 },
    '크론 "' + cron + '" 에서의 하루 발동 횟수가 기록과 다르다. 주기를 바꿨으면 '
    + '이 숫자를 고치고 그 변화가 받아들일 만한지 적어 두라.');
});

test('scheduled() consults the gate table rather than a copy of its conditions', () => {
  // 조건을 표에서 떼어 내고 scheduled() 안에 다시 베껴 넣으면 위의 모든 대조가
  // 무의미해진다 — 표는 통과하고 워커는 다른 조건으로 돈다. 실제 호출로 증명하는
  // 쪽은 test/marketing-social-phase7-publishing.test.mjs 가 D1 을 세운 상태로
  // 18:17 과 18:18 을 돌려 맡고 있다. 여기서는 그 둘이 같은 조건을 보고 있다는
  // 것만 지킨다: scheduled() 블록에 분 산술이 다시 나타나면 막는다.
  const source = read('marketing-publishing-worker.js');
  const scheduledBlock = /async scheduled\(event, env, ctx\) \{([\s\S]*?)\n  \},/.exec(source);
  assert.ok(scheduledBlock, 'the scheduled() block must be findable');
  const body = scheduledBlock[1].replace(/\/\/[^\n]*/g, '');
  for (const name of RECORDED_GATES) {
    assert.ok(body.includes('SCHEDULED_GATES.' + name + '.due('),
      'scheduled() must gate ' + name + ' through SCHEDULED_GATES.' + name + '.due()');
  }
  assert.doesNotMatch(body, /getUTCMinutes\(\)|getUTCHours\(\)/,
    'scheduled() must not compute minute conditions of its own; they belong in SCHEDULED_GATES');
  assert.doesNotMatch(body, /tokenHealthDue\(/,
    'token health must be reached through the gate table so the reachability check covers it');
});
