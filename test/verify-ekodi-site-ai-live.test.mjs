// 사이트AI 운영 증명(읽기 전용)의 경계.
//
// 2026-12-09 부터 이 증명이 매번 'site_ai_fleet_false_claim' 하나만 남기고
// 실패했다. 그 한 낱말로는 다섯 항목 중 무엇이 어긋났는지 알 수 없어, 빨간 레인이
// 사흘 넘게 방치되었다. 이 시험은 '무엇이 어떻게 틀렸는지' 를 증명이 말하도록
// 고정한다. 순수 함수인데도 단위 시험이 없었던 것이 방치의 한 원인이었다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyLiveSiteAiFleet, eligibleLiveSites, PROOF_MESSAGE_MAX } from '../scripts/verify-ekodi-site-ai-live.mjs';

const detailPathOf = site => new URL(site.canonicalUrl).pathname.replace(/\/$/, '') + '/admin/services';

/** 정직하게 '미검증' 을 보고하는 플릿 응답. */
function honestPayload(overrides = {}) {
  const known = eligibleLiveSites();
  return {
    ok: true,
    contract: 'ekodi.site-ai.fleet-readonly.v1',
    integration: 'observation_only',
    verifiedLiveAgentsAvailable: false,
    workspaceAuthorizationVerified: false,
    siteCount: known.length,
    entries: known.map(site => ({
      siteId: site.id,
      siteAiRunningVerified: false,
      siteAiRegistrationVerified: false,
      workspaceIdVerified: false,
      siteAiStatus: 'unverified',
      detailPath: detailPathOf(site),
    })),
    ...overrides,
  };
}

const firstSite = () => eligibleLiveSites()[0];

test('시험 전제: 대상 사이트가 있다', () => {
  assert.ok(eligibleLiveSites().length > 0, '대상 사이트가 없으면 이 증명은 아무것도 보지 않는다');
});

test('정직한 응답은 통과한다', () => {
  const out = verifyLiveSiteAiFleet(honestPayload());
  assert.equal(out.siteCount, eligibleLiveSites().length);
});

test('어긋난 항목을 이름과 기대·실제 값으로 말한다', () => {
  const cases = [
    ['siteAiRunningVerified', true],
    ['siteAiRegistrationVerified', true],
    ['workspaceIdVerified', true],
    ['siteAiStatus', 'active'],
    ['detailPath', '/wrong/path'],
  ];
  for (const [field, bad] of cases) {
    const payload = honestPayload();
    payload.entries[0] = { ...payload.entries[0], [field]: bad };
    assert.throws(() => verifyLiveSiteAiFleet(payload), error => {
      assert.match(error.message, /^site_ai_fleet_false_claim:/, field);
      assert.ok(error.message.includes(firstSite().id), field + ': 어느 사이트인지 말하지 않는다');
      assert.ok(error.message.includes(field), '어느 항목인지 말하지 않는다: ' + error.message);
      assert.ok(error.message.includes(JSON.stringify(bad)), field + ': 실제 값을 말하지 않는다');
      assert.match(error.message, /기대/, field + ': 기대값을 말하지 않는다');
      return true;
    }, field);
  }
});

test('여러 항목이 어긋나면 모두 말한다', () => {
  const payload = honestPayload();
  payload.entries[0] = {
    ...payload.entries[0],
    siteAiRegistrationVerified: true, siteAiStatus: 'active', detailPath: '/x',
  };
  assert.throws(() => verifyLiveSiteAiFleet(payload), error => {
    for (const field of ['siteAiRegistrationVerified', 'siteAiStatus', 'detailPath']) {
      assert.ok(error.message.includes(field), '하나만 말하고 멈췄다: ' + error.message);
    }
    return true;
  });
});

test('행이 아예 없으면 그 사실을 말한다', () => {
  const payload = honestPayload();
  payload.entries = payload.entries.slice(1);
  payload.siteCount = payload.entries.length;
  // 개수가 먼저 어긋나므로 등록부 불일치로 걸린다 — 그 순서가 유지되는지도 본다.
  assert.throws(() => verifyLiveSiteAiFleet(payload), /site_ai_fleet_registry_mismatch/);

  const swapped = honestPayload();
  swapped.entries[0] = { ...swapped.entries[0], siteId: 'nowhere' };
  assert.throws(() => verifyLiveSiteAiFleet(swapped), error => {
    assert.match(error.message, /site_ai_fleet_false_claim:.*:row_missing/);
    assert.ok(error.message.includes(firstSite().id));
    return true;
  });
});

test('계약이 어긋나면 항목을 보기 전에 멈춘다', () => {
  for (const [field, bad] of [
    ['ok', false], ['contract', 'other.v1'], ['integration', 'live'],
    ['verifiedLiveAgentsAvailable', true], ['workspaceAuthorizationVerified', true], ['entries', {}],
  ]) {
    assert.throws(() => verifyLiveSiteAiFleet(honestPayload({ [field]: bad })),
      /site_ai_fleet_contract_invalid/, field);
  }
});

test('같은 사이트가 두 번 오면 걸러낸다', () => {
  const payload = honestPayload();
  payload.entries[1] = { ...payload.entries[0] };
  assert.throws(() => verifyLiveSiteAiFleet(payload), /site_ai_fleet_duplicate_ids/);
});

test('운영 확인을 주장하면 그 값을 말한다', () => {
  const payload = honestPayload();
  payload.entries[0] = { ...payload.entries[0], lastImprovement: { productionVerified: true } };
  assert.throws(() => verifyLiveSiteAiFleet(payload), error => {
    assert.match(error.message, /site_ai_fleet_production_claim:/);
    assert.ok(error.message.includes(firstSite().id));
    assert.match(error.message, /productionVerified=true/);
    return true;
  });
  // undefined·false 는 주장이 아니다.
  for (const productionVerified of [undefined, false]) {
    const ok = honestPayload();
    ok.entries[0] = { ...ok.entries[0], lastImprovement: { productionVerified } };
    assert.doesNotThrow(() => verifyLiveSiteAiFleet(ok), JSON.stringify(productionVerified));
  }
});

test('실패 메시지에 비밀값이 섞이지 않는다', () => {
  const payload = honestPayload();
  payload.entries[0] = { ...payload.entries[0], siteAiStatus: 'active', token: 'secret-token-value' };
  assert.throws(() => verifyLiveSiteAiFleet(payload), error => {
    assert.ok(!error.message.includes('secret-token-value'), '행 전체를 그대로 쏟아냈다');
    assert.ok(!/Bearer|authorization/i.test(error.message));
    return true;
  });
});

test('실패 메시지 상한이 최악의 진단을 자르지 않는다', () => {
  // 2026-12-11: 상한이 100자였고, 실제 실패가 'siteAiStatus(기대 "' 에서 잘렸다.
  // 진단을 자세히 적어 놓고 출력에서 자르면 아무 소용이 없다. 기대 숫자를 손으로
  // 적지 않고, 다섯 항목이 모두 어긋난 '최악의 메시지' 를 실제로 만들어 재 본다.
  const payload = honestPayload();
  payload.entries[0] = {
    ...payload.entries[0],
    siteAiRunningVerified: true,
    siteAiRegistrationVerified: true,
    workspaceIdVerified: true,
    siteAiStatus: 'needs_reverification',
    detailPath: '/some/other/path/admin/services',
  };
  let message = '';
  try { verifyLiveSiteAiFleet(payload); } catch (error) { message = error.message; }
  assert.ok(message, '최악의 경우가 실패하지 않았다 — 시험 전제가 깨졌다');
  assert.ok(message.length <= PROOF_MESSAGE_MAX,
    '다섯 항목이 모두 어긋나면 상한(' + PROOF_MESSAGE_MAX + '자)에서 잘린다: ' + message.length + '자');
  // 상한이 무한이어도 안 된다 — 로그가 터진다.
  assert.ok(PROOF_MESSAGE_MAX <= 2000, '상한이 사실상 없어졌다');
});
