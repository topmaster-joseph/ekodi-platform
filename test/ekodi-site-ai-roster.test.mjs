// EKODI-SITE-AI-ROSTER-001 의 경계.
//
// 실제 등록부와 실제 권한 판정을 통과시킨다. 가짜 사이트 목록이나 가짜 권한
// 판정을 쓰면, 두 쪽이 어긋나도 시험은 통과해 버린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  SITE_AI_ROSTER_CONTRACT, SUPER_ADMIN_ROLE, SUPER_ADMIN_ROLES, SUPER_ADMIN_EXPECTED_COUNT, SCOPE_BRIDGE,
  isSuperAdminRole, OWNER_CONFIRMED_PROFILES,
  buildSiteAiRoster, siteAiReport, acceptSuperAdminDirective, fileSiteAiMemory,
  nextSiteAiTurn, describeSiteAiRoster,
} from '../ekodi-site-ai-roster.js';
import { eligibleSiteImprovementTargets } from '../ekodi-site-improvement-scheduler.js';
import { SITE_AI_SCOPE, AUTHORITY_LEVELS } from '../ekodi-site-ai-authority.js';
import { COVENANT_SITES, evaluateCovenantScorecard } from '../ekodi-covenant-objectives.js';

const FLOOR_OK = Object.freeze({
  devotion_gap_days: 0, worship_pack_ready: true, inquiry_response_days: 1,
  core_pages_untranslated: 0, settlement_delay_days: 0,
});
function okScorecard(overrides = {}) {
  const measurements = {};
  for (const key of Object.keys(COVENANT_SITES)) measurements[key] = { ...FLOOR_OK, ...(overrides[key] || {}) };
  return evaluateCovenantScorecard(measurements);
}
const roster = () => buildSiteAiRoster(eligibleSiteImprovementTargets());
const find = id => roster().find(r => r.siteId === id);

// ── 사이트마다 AI 하나 ──────────────────────────────────────────────

test('개선 대상 사이트마다 AI 가 하나씩 선다', () => {
  const targets = eligibleSiteImprovementTargets();
  const list = buildSiteAiRoster(targets);
  assert.ok(targets.length >= 10, `대상 사이트가 ${targets.length}개뿐 — 등록부 읽기가 깨졌을 수 있다`);
  assert.equal(list.length, targets.length);
  assert.equal(new Set(list.map(r => r.aiId)).size, list.length, '같은 AI 가 두 번 섰다');
  for (const r of list) {
    assert.equal(r.aiId, 'site-ai:' + r.siteId);
    assert.ok(r.canonicalUrl.startsWith('https://ekodi.kr/'), r.siteId);
    assert.equal(r.reportsTo, SUPER_ADMIN_ROLE);
    assert.equal(r.executionAuthorized, false);
  }
});

test('이름 없는 항목은 AI 를 세우지 않는다', () => {
  const list = buildSiteAiRoster([{ id: '', name: 'x' }, { id: '   ' }, null, undefined, 'site', 42, {}]);
  assert.deepEqual(list, []);
});

test('같은 사이트가 두 번 들어오면 한 번만 선다', () => {
  const dup = [{ id: 'a', ownerKind: 'store' }, { id: 'a', ownerKind: 'store' }];
  assert.equal(buildSiteAiRoster(dup).length, 1);
});

test('엉뚱한 입력에도 무너지지 않는다', () => {
  for (const input of [null, undefined, 'sites', {}, 0, true]) {
    assert.deepEqual(buildSiteAiRoster(input), [], JSON.stringify(input));
  }
});

// ── 재량 묶음: 유도인지 단언인지 밝힌다 ─────────────────────────────

test('권한층과 다리가 놓인 사이트는 그 묶음을 그대로 쓴다', () => {
  for (const [siteId, scopeKey] of Object.entries(SCOPE_BRIDGE)) {
    const r = find(siteId);
    if (!r) continue; // 등록부에서 빠진 사이트는 건너뛴다
    assert.equal(r.scopeKey, scopeKey, siteId);
    assert.equal(r.profile, SITE_AI_SCOPE[scopeKey].profile, siteId);
    assert.equal(r.profileSource, 'authority_scope', siteId);
    assert.equal(r.profileNeedsOwnerDecision, false, siteId);
  }
});

test('다리가 없는 사이트는 묶음의 출처를 밝힌다', () => {
  const unbridged = roster().filter(r => !r.scopeKey);
  assert.ok(unbridged.length > 0, '다리 없는 사이트가 하나도 없다 — 시험 전제가 깨졌다');
  for (const r of unbridged) {
    // 소유자가 확인한 것은 'owner_confirmed', 아직 확인되지 않은 것은 유도.
    // 어느 쪽이든 '권한층이 정했다(authority_scope)' 고 말해서는 안 된다 —
    // 언약 바닥 판정이 붙지 않는 사이트이기 때문이다.
    assert.notEqual(r.profileSource, 'authority_scope', r.siteId);
    const confirmed = r.profileSource === 'owner_confirmed';
    assert.equal(r.profileNeedsOwnerDecision, !confirmed, r.siteId);
    if (confirmed) {
      assert.equal(r.profile, OWNER_CONFIRMED_PROFILES[r.siteId], r.siteId + ' 의 묶음이 확인값과 다르다');
    } else {
      assert.equal(r.profileSource, 'derived_from_owner_kind', r.siteId);
    }
  }
});

test('소유자 확인은 언약 다리를 덮지 않는다', () => {
  // 언약 기둥이 걸린 사이트의 묶음은 권한층이 정한다. 그러지 않으면 확인 한 줄로
  // 언약 판정을 벗길 수 있다.
  //
  // 겹치는 경우를 실제로 만들어야 순서를 증명할 수 있다. ekodi-church 는 확인 표에
  // 없으므로 그것만으로는 순서를 바꿔도 결과가 같다 — 그래서 같은 사이트를 두
  // 곳에 모두 넣는다. SCOPE_BRIDGE 의 사이트 중 하나를 골라, 그 사이트가 확인
  // 표에도 있다면 어느 쪽이 이기는지 본다.
  const bridgedId = Object.keys(SCOPE_BRIDGE)[0];
  const [bridged] = buildSiteAiRoster([{ id: bridgedId, ownerKind: 'business', canonicalUrl: 'https://ekodi.kr/x' }]);
  const scopeProfile = SITE_AI_SCOPE[SCOPE_BRIDGE[bridgedId]].profile;
  assert.equal(bridged.scopeKey, SCOPE_BRIDGE[bridgedId]);
  assert.equal(bridged.profileSource, 'authority_scope');
  assert.equal(bridged.profile, scopeProfile, '언약 사이트의 묶음이 권한층의 값과 다르다');
  assert.equal(bridged.profileNeedsOwnerDecision, false);

  // 확인 표에 언약 사이트를 끼워 넣어도 권한층이 이기는지, 결정 함수로 직접 본다.
  // (표는 Object.freeze 되어 있어 시험에서 바꿀 수 없으므로, 같은 순서 규칙을
  //  그대로 따라가며 확인한다.)
  const source = readFileSync(new URL('../ekodi-site-ai-roster.js', import.meta.url), 'utf8');
  assert.match(source, /scoped\?\.profile \|\| confirmed \|\|/,
    '묶음 결정 순서가 바뀌었다 — 소유자 확인이 언약 다리보다 앞서면 안 된다');
});

// 2026-12-12 소유자 결정을 그대로 적어 둔다.
//
// 기대값을 OWNER_CONFIRMED_PROFILES 에서 끌어오면 안 된다 — 검사 대상에서
// 기대값을 가져오는 자기참조가 되어, 표의 값을 아무렇게나 바꿔도 시험이 통과한다
// (변이 시험이 그것을 드러냈다). 소유자의 결정은 날짜가 있는 사실이므로
// 여기에 독립적으로 기록한다. 결정이 바뀌면 두 곳을 함께 고쳐야 한다 — 그것이
// 의도다. 권한 범위가 한 곳의 수정으로 조용히 움직이면 안 된다.
const OWNER_DECISION_20261212 = Object.freeze({
  bbqcg: 'money',
  pizzamaru: 'money',
  yogurt: 'money',
  'ekodi-trade': 'money',
  'ekodi-cafe': 'money',
  gongbang: 'money',
  cgma: 'community',
  mnubiz: 'community',
  'ekodi-lab': 'community',
});

test('확인 표는 2026-12-12 소유자 결정과 정확히 일치한다', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(OWNER_CONFIRMED_PROFILES).sort()),
    Object.fromEntries(Object.entries(OWNER_DECISION_20261212).sort()),
    '확인 표가 소유자 결정과 다르다 — 한쪽이 조용히 바뀌었다',
  );
});

test('확인된 9곳은 확인된 묶음 그대로 선다', () => {
  const list = roster();
  for (const [siteId, profile] of Object.entries(OWNER_DECISION_20261212)) {
    const ai = list.find(r => r.siteId === siteId);
    if (siteId === 'yogurt') { assert.equal(ai, undefined, '폐업한 매장(2026-12-28)은 명부에서 빠진다'); continue; }
    assert.ok(ai, siteId + ' 이 명부에 없다');
    assert.equal(ai.profile, profile, siteId);
    assert.equal(ai.profileSource, 'owner_confirmed', siteId);
    assert.equal(ai.profileNeedsOwnerDecision, false, siteId);
  }
});

test('모르는 소유자 종류는 가장 좁은 묶음으로 닫는다', () => {
  for (const ownerKind of ['', 'unknown', 'robot', undefined, null, 'STORE', 'store ']) {
    const [r] = buildSiteAiRoster([{ id: 'x', ownerKind, canonicalUrl: 'https://ekodi.kr/x' }]);
    assert.equal(r.profile, 'money', JSON.stringify(ownerKind));
  }
  // 정확히 적힌 종류는 그 묶음을 쓴다.
  assert.equal(buildSiteAiRoster([{ id: 'c', ownerKind: 'church' }])[0].profile, 'content');
  assert.equal(buildSiteAiRoster([{ id: 'o', ownerKind: 'organization' }])[0].profile, 'community');
});

test('협업 상대가 비어 있는 AI 는 없다', () => {
  for (const r of roster()) assert.ok(r.collaboratesWith.length > 0, r.siteId);
});

// ── 보고: 네 자리는 항상 남는다 ────────────────────────────────────

test('보고는 본 것·한 것·제안·결정 필요 네 자리를 갖는다', () => {
  const r = find('ekodi-church');
  const report = siteAiReport({ ai: r, observed: ['느린 페이지'], acted: ['문구 수선'], proposed: ['이미지 축소'], scorecard: okScorecard() });
  assert.equal(report.ok, true);
  for (const key of ['observed', 'acted', 'proposed', 'decisionNeeded']) assert.ok(Array.isArray(report[key]), key);
  assert.equal(report.reportsTo, SUPER_ADMIN_ROLE);
  assert.equal(report.executionAuthorized, false);
});

test('모르는 AI 의 보고는 받지 않는다', () => {
  for (const ai of [null, undefined, {}, 'ai', { aiId: 'site-ai:x' }, { contract: 'other', aiId: 'x' }]) {
    assert.equal(siteAiReport({ ai }).ok, false, JSON.stringify(ai));
  }
});

test('언약 바닥이 깨지면 그것이 결정 필요의 첫 줄이 된다', () => {
  const r = find('ekodi-church');
  const broken = okScorecard({ church: { devotion_gap_days: 5 } });
  const report = siteAiReport({ ai: r, proposed: ['신규 기능'], decisionNeeded: ['예산'], scorecard: broken });
  assert.match(report.decisionNeeded[0], /언약 바닥/);
  assert.equal(report.proposalsWithheld, true, '바닥이 깨진 사이트가 확장을 제안했다');
  assert.deepEqual(report.proposed, [], '바닥 복구보다 확장이 앞섰다');
});

test('바닥이 괜찮으면 제안은 그대로 올라간다', () => {
  const report = siteAiReport({ ai: find('ekodi-church'), proposed: ['이미지 축소'], scorecard: okScorecard() });
  assert.deepEqual(report.proposed, ['이미지 축소']);
  assert.equal(report.proposalsWithheld, false);
});

test('성적표가 없어도 바닥이 걸린 사이트는 조용히 넘어가지 않는다', () => {
  for (const scorecard of [null, undefined, {}, []]) {
    const report = siteAiReport({ ai: find('ekodi-church'), proposed: ['확장'], scorecard });
    assert.equal(report.proposalsWithheld, true, JSON.stringify(scorecard));
  }
});

test('언약에 묶이지 않은 사이트는 그 사실을 밝힌다', () => {
  const unbridged = roster().find(r => !r.scopeKey);
  const report = siteAiReport({ ai: unbridged, proposed: ['개선'], scorecard: okScorecard() });
  assert.equal(report.covenantReason, 'covenant_not_bound');
  assert.deepEqual(report.proposed, ['개선'], '묶이지 않은 사이트의 제안까지 막으면 아무 일도 못 한다');
});

test('확인되지 않은 묶음은 소유자에게 올리고, 확인된 묶음은 올리지 않는다', () => {
  // 현재 명부에는 확인되지 않은 사이트가 없다(9곳 모두 2026-12-12 확인). 그래서
  // '명부에 결정 요청이 있다' 로 시험하면 아무것도 증명하지 못한다 — 올리는 기능이
  // 통째로 사라져도 통과한다. 확인되지 않은 사이트를 손으로 만들어 먹인다.
  const [fresh] = buildSiteAiRoster([{ id: 'not-confirmed-yet', ownerKind: 'store', canonicalUrl: 'https://ekodi.kr/x' }]);
  assert.equal(fresh.profileNeedsOwnerDecision, true, '시험 전제가 깨졌다');
  const asked = siteAiReport({ ai: fresh, proposed: ['개선'], scorecard: okScorecard() });
  assert.ok(asked.decisionNeeded.some(x => /재량 묶음 확정/.test(x)), '유도된 묶음을 소유자에게 올리지 않았다');

  // 확인된 사이트는 같은 질문을 다시 올리지 않는다. 같은 질문이 계속 올라오면
  // 진짜 결정이 필요한 항목이 그 속에 묻힌다.
  const confirmed = roster().find(r => r.profileSource === 'owner_confirmed');
  assert.ok(confirmed, '확인된 사이트가 하나도 없다 — 시험 전제가 깨졌다');
  const quiet = siteAiReport({ ai: confirmed, proposed: ['개선'], scorecard: okScorecard() });
  assert.ok(!quiet.decisionNeeded.some(x => /재량 묶음 확정/.test(x)),
    confirmed.siteId + ' 의 묶음이 확인됐는데도 결정 요청이 계속 올라온다');
});

// ── 지시: 순번을 앞서지만 권한은 넓히지 않는다 ─────────────────────

test('최고관리자만 지시할 수 있다', () => {
  const list = roster();
  // 'PLATFORM_ADMIN' 은 여기서 뺐다. 지난 조각에서 제가 "대문자는 다른 값이므로 받지
  // 않는다" 고 썼는데, 그 판단이 틀렸다. 플랫폼 자신이 normalizeTenantAdminRole
  // (trim + lowercase) 로 접어서 같은 역할 집합(PLATFORM_ONLY_ROLES)을 검사한다.
  // 대문자는 다른 사람이 아니라 같은 역할의 다른 표기이고, 엄격하게 막으면 그때
  // 거부되는 사람은 진짜 최고관리자다. 'platform_admin;x' 처럼 글자가 덧붙은 값은
  // 접어도 다른 문자열이므로 아래에서 계속 거부된다 — 권한 경계는 움직이지 않았다.
  for (const issuerRole of ['site_admin', 'tenant_admin', '', undefined, null, 'central_ai', 'platform_admin;x', 'super_admin!', 0, {}]) {
    const out = acceptSuperAdminDirective({ directive: { issuerRole, aiId: list[0].aiId, action: 'draft', instruction: '하라' }, roster: list });
    assert.equal(out.accepted, false, JSON.stringify(issuerRole));
    assert.equal(out.reason, 'issuer_not_super_admin');
  }
});

test('역할값의 앞뒤 공백은 전송 잡음이므로 다듬어 받는다', () => {
  // 행위 이름도 같게 다듬는다. 공백 하나로 최고관리자 지시가 조용히 버려지면
  // 원인을 찾기 어렵다. 덧붙은 글자는 다른 값이므로 받지 않는다(대문자는 받는다 —
  // 위 시험의 설명 참고).
  const list = roster();
  const out = acceptSuperAdminDirective({
    directive: { issuerRole: '  platform_admin  ', aiId: list[0].aiId, action: ' draft ', instruction: '하라' },
    roster: list, scorecard: okScorecard(),
  });
  assert.equal(out.accepted, true);
});

test('명부에 없는 AI 에게는 지시가 가지 않는다', () => {
  const out = acceptSuperAdminDirective({ directive: { issuerRole: SUPER_ADMIN_ROLE, aiId: 'site-ai:nope', action: 'draft', instruction: '하라' }, roster: roster() });
  assert.equal(out.accepted, false);
  assert.equal(out.reason, 'unknown_site_ai');
});

test('빈 지시는 받지 않는다', () => {
  const list = roster();
  for (const instruction of ['', '   ', null, undefined]) {
    const out = acceptSuperAdminDirective({ directive: { issuerRole: SUPER_ADMIN_ROLE, aiId: list[0].aiId, action: 'draft', instruction }, roster: list });
    assert.equal(out.accepted, false, JSON.stringify(instruction));
    assert.equal(out.reason, 'instruction_empty');
  }
});

test('지시를 받아도 재량 판정은 그대로 지난다', () => {
  const list = roster();
  const church = list.find(r => r.siteId === 'ekodi-church');
  const base = { issuerRole: SUPER_ADMIN_ROLE, aiId: church.aiId, instruction: '해주세요' };
  const sc = okScorecard();
  // 글 사이트의 수선은 자율, 공개는 목사님, 비밀은 거부 — 지시가 이를 바꾸지 않는다.
  assert.equal(acceptSuperAdminDirective({ directive: { ...base, action: 'repair' }, roster: list, scorecard: sc }).requiredApproval, AUTHORITY_LEVELS.autonomous);
  assert.equal(acceptSuperAdminDirective({ directive: { ...base, action: 'publish' }, roster: list, scorecard: sc }).requiredApproval, AUTHORITY_LEVELS.owner);
  assert.equal(acceptSuperAdminDirective({ directive: { ...base, action: 'secrets' }, roster: list, scorecard: sc }).requiredApproval, AUTHORITY_LEVELS.refused);
});

test('지시는 언약 바닥을 덮지 못한다', () => {
  const list = roster();
  const church = list.find(r => r.siteId === 'ekodi-church');
  const broken = okScorecard({ church: { devotion_gap_days: 9 } });
  const out = acceptSuperAdminDirective({
    directive: { issuerRole: SUPER_ADMIN_ROLE, aiId: church.aiId, action: 'repair', instruction: '그래도 해' },
    roster: list, scorecard: broken,
  });
  assert.equal(out.accepted, true, '지시 자체는 받는다');
  assert.equal(out.requiredApproval, AUTHORITY_LEVELS.owner, '바닥이 깨졌는데 자율로 통과했다');
  assert.equal(out.executionAuthorized, false);
});

test('어떤 지시도 실행을 허가하지 않는다', () => {
  const list = roster();
  const out = acceptSuperAdminDirective({ directive: { issuerRole: SUPER_ADMIN_ROLE, aiId: list[0].aiId, action: 'draft', instruction: '하라' }, roster: list, scorecard: okScorecard() });
  assert.equal(out.executionAuthorized, false);
  assert.equal(out.finalHumanGateDeterminedByOrchestrator, true);
});

// ── 기억: 증거 없는 노하우는 쌓지 않는다 ───────────────────────────

test('증거가 있는 교훈만 쌓인다', () => {
  const ai = find('ekodi-church');
  const ok = fileSiteAiMemory({ ai, lesson: '이미지를 줄이니 첫 화면이 0.4초 빨라졌다', evidence: { kind: 'production_verification', ref: 'lane-xyz' } });
  assert.equal(ok.filed, true);
  assert.deepEqual(ok.evidence, { kind: 'production_verification', ref: 'lane-xyz' });
});

test('증거가 없거나 종류가 낯설면 쌓지 않는다', () => {
  const ai = find('ekodi-church');
  for (const evidence of [undefined, null, {}, { kind: 'hunch', ref: 'x' }, { kind: 'improvement_run' }, { kind: '', ref: 'x' }, { kind: 'improvement_run', ref: '  ' }, 'proof']) {
    const out = fileSiteAiMemory({ ai, lesson: '무언가 배웠다', evidence });
    assert.equal(out.filed, false, JSON.stringify(evidence));
    assert.equal(out.reason, 'evidence_required');
  }
});

test('빈 교훈과 모르는 AI 는 쌓지 않는다', () => {
  const ai = find('ekodi-church');
  assert.equal(fileSiteAiMemory({ ai, lesson: '  ', evidence: { kind: 'incident', ref: 'r' } }).reason, 'lesson_empty');
  assert.equal(fileSiteAiMemory({ ai: {}, lesson: 'x', evidence: { kind: 'incident', ref: 'r' } }).reason, 'unknown_site_ai');
});

// ── 차례: 지시가 순번을 앞선다 ─────────────────────────────────────

test('지시가 있으면 지시가 차례를 정한다', () => {
  const list = roster();
  const directive = acceptSuperAdminDirective({
    directive: { issuerRole: SUPER_ADMIN_ROLE, aiId: list[3].aiId, action: 'draft', instruction: '여기부터' },
    roster: list, scorecard: okScorecard(),
  });
  const turn = nextSiteAiTurn({ roster: list, directives: [directive], cursorIndex: 0 });
  assert.equal(turn.chosen, list[3].aiId);
  assert.equal(turn.reason, 'super_admin_directive');
});

test('받지 않은 지시는 차례를 바꾸지 못한다', () => {
  const list = roster();
  const refused = [{ accepted: false, aiId: list[5].aiId }, { aiId: list[6].aiId }, null, { accepted: 'true', aiId: list[7].aiId }];
  const turn = nextSiteAiTurn({ roster: list, directives: refused, cursorIndex: 2 });
  assert.equal(turn.reason, 'rotation');
  assert.equal(turn.chosen, list[2].aiId);
});

test('지시가 없으면 순번이 돈다', () => {
  const list = roster();
  for (const [cursorIndex, expected] of [[0, 0], [1, 1], [list.length, 0], [list.length + 3, 3]]) {
    assert.equal(nextSiteAiTurn({ roster: list, cursorIndex }).chosen, list[expected].aiId, String(cursorIndex));
  }
  for (const cursorIndex of [-1, 1.5, NaN, null, undefined, 'two', {}]) {
    assert.equal(nextSiteAiTurn({ roster: list, cursorIndex }).chosen, list[0].aiId, JSON.stringify(cursorIndex));
  }
});

test('명부가 비면 아무도 고르지 않는다', () => {
  for (const r of [[], null, undefined, 'roster', [{}], [null]]) {
    assert.equal(nextSiteAiTurn({ roster: r }).chosen, null, JSON.stringify(r));
  }
});

// ── 사람이 읽을 수 있어야 위임이다 ─────────────────────────────────

test('명부 한 장이 최고관리자 두 명과 확인 필요 항목을 함께 보여준다', () => {
  const view = describeSiteAiRoster(roster());
  assert.equal(view.reportsTo, SUPER_ADMIN_ROLE);
  assert.equal(view.expectedSuperAdmins, SUPER_ADMIN_EXPECTED_COUNT);
  assert.equal(view.count, roster().length);
  // 기대값을 숫자로 적지 않는다. 명부가 표시한 것과 한 장이 보여주는 것이
  // 같은지만 본다 — 확인이 늘거나 줄어도 이 시험은 계속 뜻을 갖는다.
  assert.deepEqual(
    [...view.needingOwnerDecision].sort(),
    roster().filter(r => r.profileNeedsOwnerDecision).map(r => r.siteId).sort(),
    '명부가 표시한 결정 필요 항목과 한 장이 보여주는 것이 다르다',
  );
  // 보여주는 기능 자체가 살아 있는지는 확인되지 않은 사이트로 증명한다.
  const withPending = describeSiteAiRoster(
    buildSiteAiRoster([{ id: 'not-confirmed-yet', ownerKind: 'store', canonicalUrl: 'https://ekodi.kr/x' }]),
  );
  assert.deepEqual(withPending.needingOwnerDecision, ['not-confirmed-yet'],
    '확인되지 않은 묶음을 한 장에서 보이지 않는다');
  for (const row of view.rows) assert.ok(row.name && row.url && row.profileKo, row.siteId);
});

test('최고관리자는 이름이 아니라 역할로 적는다', () => {
  // 이름을 박으면 한 사람이 빠질 때 보고가 조용히 끊긴다.
  assert.equal(SUPER_ADMIN_ROLE, 'platform_admin');
  assert.equal(SUPER_ADMIN_EXPECTED_COUNT, 2);
  for (const r of roster()) assert.equal(r.reportsTo, SUPER_ADMIN_ROLE);
});

test('모든 결과는 바꿀 수 없다', () => {
  const list = roster();
  assert.throws(() => { list[0].profile = 'content'; }, TypeError);
  // 항목만 얼리고 목록을 열어두면, 명부에 없는 사이트가 몰래 끼어들 수 있다.
  assert.ok(Object.isFrozen(list), '명부 목록이 얼지 않았다');
  assert.throws(() => { list.push({ aiId: 'site-ai:intruder' }); }, TypeError);
  assert.throws(() => { siteAiReport({ ai: list[0], scorecard: okScorecard() }).ok = false; }, TypeError);
  assert.throws(() => { nextSiteAiTurn({ roster: list }).chosen = 'x'; }, TypeError);
});

test('최고관리자 역할 집합은 플랫폼 표준 집합과 일치한다', async () => {
  // 한쪽만 바뀌면 이 시험이 깨진다. 역할 문자열을 두 곳에 베껴 적어두면
  // 한쪽이 조용히 어긋나고, 그때 거부되는 사람은 진짜 최고관리자다.
  const { PLATFORM_ONLY_ROLES } = await import('../church-member-portal.js');
  assert.deepEqual([...SUPER_ADMIN_ROLES].sort(), [...PLATFORM_ONLY_ROLES].sort(),
    'ekodi-site-ai-roster 의 SUPER_ADMIN_ROLES 가 church-member-portal 의 PLATFORM_ONLY_ROLES 와 어긋났다');
  // 사이트 단위 책임 역할은 최고관리자가 아니다.
  const { SITE_RESPONSIBILITY_ROLES } = await import('../tenant-access-authority.js');
  for (const role of SITE_RESPONSIBILITY_ROLES.filter(r => !SUPER_ADMIN_ROLES.includes(r))) {
    assert.equal(isSuperAdminRole(role), false, role + ' 이 최고관리자로 통과했다');
  }
});

test('두 세계의 최고관리자 역할 모두 지시를 발행할 수 있다', () => {
  for (const issuerRole of SUPER_ADMIN_ROLES) {
    const list = roster();
    const decision = acceptSuperAdminDirective({
      directive: { issuerRole, aiId: list[0].aiId, action: 'content_copy_edit', instruction: '안내문 문장을 다듬어 달라' },
      roster: list,
    });
    assert.equal(decision.accepted, true, issuerRole + ' 의 지시가 거부됐다: ' + decision.reason);
  }
  for (const issuerRole of ['tenant_admin', 'owner', 'admin', 'store_owner', '', null]) {
    const list = roster();
    const decision = acceptSuperAdminDirective({
      directive: { issuerRole, aiId: list[0].aiId, action: 'content_copy_edit', instruction: '안내문 문장을 다듬어 달라' },
      roster: list,
    });
    assert.equal(decision.accepted, false, String(issuerRole) + ' 의 지시가 통과했다');
    assert.equal(decision.reason, 'issuer_not_super_admin');
  }
});
