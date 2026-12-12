// 사이트AI 운영 증명(읽기 전용)의 경계.
//
// 2026-12-09 부터 이 증명이 매번 'site_ai_fleet_false_claim' 하나만 남기고
// 실패했다. 그 한 낱말로는 다섯 항목 중 무엇이 어긋났는지 알 수 없어, 빨간 레인이
// 사흘 넘게 방치되었다. 이 시험은 '무엇이 어떻게 틀렸는지' 를 증명이 말하도록
// 고정한다. 순수 함수인데도 단위 시험이 없었던 것이 방치의 한 원인이었다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyLiveSiteAiFleet, eligibleLiveSites, PROOF_MESSAGE_MAX, ALLOWED_SITE_AI_STATUSES } from '../scripts/verify-ekodi-site-ai-live.mjs';
import { SITE_AI_VERIFIED_STATUSES } from '../ekodi-site-ai-fleet-readonly.js';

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
  // status 'unverified' 인 행에서 이 값들은 모두 불변식을 깬다.
  const cases = [
    ['siteAiRunningVerified', true],
    ['siteAiRegistrationVerified', true],
    ['workspaceIdVerified', true],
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
  // 불변식 아래에서 실제로 셋이 어긋나는 모습: 상태는 '미검증' 인데 등록됐다고
  // 하고, 가동 중이라고 하고, 상세경로까지 다르다.
  payload.entries[0] = {
    ...payload.entries[0],
    siteAiRegistrationVerified: true, siteAiRunningVerified: true, detailPath: '/x',
  };
  assert.throws(() => verifyLiveSiteAiFleet(payload), error => {
    for (const field of ['siteAiRegistrationVerified', 'siteAiRunningVerified', 'detailPath']) {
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

// ── 스냅숏이 아니라 불변식 ────────────────────────────────────────
//
// 2026-12-12: 이 증명은 본래 '어떤 사이트AI 도 검증되지 않았다' 를 요구했다.
// pizzamaru 의 사이트AI 가 실제로 등록되자(status 'ready') 매번 실패했고,
// 사흘 넘게 방치되었다. 플릿은 거짓을 말하지 않았다 — 요구가 낡았다.
//
// 아래 시험들이 '지금 무엇을 보호하는가' 를 정한다. 느슨해지면 여기서 깨진다.

const withEntry = over => {
  const payload = honestPayload();
  payload.entries[0] = { ...payload.entries[0], ...over };
  return payload;
};

test('등록된 사이트AI 가 정직하게 보고하면 통과한다 (ready, 가동 아님)', () => {
  // 2026-12-12 운영에서 실제로 본 모습이다.
  const out = verifyLiveSiteAiFleet(withEntry({
    siteAiRegistrationVerified: true, siteAiStatus: 'ready', siteAiRunningVerified: false,
  }));
  assert.equal(out.siteCount, eligibleLiveSites().length);
});

test('가동 중이 아닌데 가동 중이라 하면 걸린다', () => {
  for (const status of Object.keys(SITE_AI_VERIFIED_STATUSES).filter(s => s !== 'active')) {
    assert.throws(() => verifyLiveSiteAiFleet(withEntry({
      siteAiRegistrationVerified: true, siteAiStatus: status, siteAiRunningVerified: true,
    })), error => {
      assert.match(error.message, /siteAiRunningVerified/, status);
      return true;
    }, status + ' 에서 가동 중 주장이 통과했다');
  }
  // active 일 때는 참이어야 하고, 거짓이면 그것도 어긋남이다.
  assert.doesNotThrow(() => verifyLiveSiteAiFleet(withEntry({
    siteAiRegistrationVerified: true, siteAiStatus: 'active', siteAiRunningVerified: true,
  })));
  assert.throws(() => verifyLiveSiteAiFleet(withEntry({
    siteAiRegistrationVerified: true, siteAiStatus: 'active', siteAiRunningVerified: false,
  })), /siteAiRunningVerified/);
});

test('상태 없이 등록됨이라 하면 걸린다', () => {
  assert.throws(() => verifyLiveSiteAiFleet(withEntry({
    siteAiRegistrationVerified: true, siteAiStatus: 'unverified',
  })), /siteAiRegistrationVerified/);
  // 반대도 마찬가지 — 상태는 있는데 등록됨이 아니라고 하면 어긋남이다.
  assert.throws(() => verifyLiveSiteAiFleet(withEntry({
    siteAiRegistrationVerified: false, siteAiStatus: 'ready',
  })), /siteAiRegistrationVerified/);
});

test('작업공간 신원 검증은 어떤 상태에서도 주장할 수 없다', () => {
  for (const status of ALLOWED_SITE_AI_STATUSES) {
    assert.throws(() => verifyLiveSiteAiFleet(withEntry({
      workspaceIdVerified: true,
      siteAiStatus: status,
      siteAiRegistrationVerified: status !== 'unverified',
      siteAiRunningVerified: status === 'active',
    })), /workspaceIdVerified/, status);
  }
});

test('모르는 상태는 아는 상태 목록과 함께 거부한다', () => {
  for (const status of ['running', 'ACTIVE', '', null, 'ready ', 42]) {
    assert.throws(() => verifyLiveSiteAiFleet(withEntry({ siteAiStatus: status })), error => {
      assert.match(error.message, /site_ai_fleet_unknown_status:/, JSON.stringify(status));
      assert.ok(error.message.includes(eligibleLiveSites()[0].id));
      assert.match(error.message, /아는 상태: /, '무엇이 허용되는지 말하지 않는다');
      return true;
    }, JSON.stringify(status));
  }
});

test('허용 상태 목록은 플릿 모듈에서 끌어온다', () => {
  // 베껴 적으면 상태가 하나 늘 때 증명이 조용히 어긋난다.
  assert.deepEqual(
    [...ALLOWED_SITE_AI_STATUSES].sort(),
    ['unverified', ...Object.keys(SITE_AI_VERIFIED_STATUSES)].sort(),
    '허용 상태 목록이 플릿 모듈과 어긋났다',
  );
});
