// EKODI-COVENANT-OBJECTIVES-001
//
// 2026-11-29 방침: 에코디가 잘 되고 있느냐의 대원칙은 에클레시아·코이노니아·
// 디아스포라·희년이며, 이를 근거로 사이트별·분야별 측정 가능한 세부 기준을 둔다.
//
// ai-governance-runtime.js 에는 이미 총괄AI와 전문 AI 16종, 상향 보고 규칙,
// 네 등급 판정이 있다. 빠져 있던 것은 결과를 재는 자였다. 이 층이 그것이고,
// 기존 판정 함수는 고치지 않는다 — 그 함수에 입력을 공급한다.
//
// 그래서 시험도 제 함수의 반환값만 보지 않는다. 실제 evaluateMissionAction 을
// 통과시켜 끝까지 human_gate 가 되는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateMissionAction } from '../ai-governance-runtime.js';
import {
  COVENANT_CRITERIA,
  COVENANT_LAYERS,
  COVENANT_SITES,
  EKODI_COVENANT_PILLARS,
  covenantActionConstraint,
  covenantCollaborationBrief,
  evaluateCovenantScorecard,
} from '../ekodi-covenant-objectives.js';

// 모든 바닥이 온전하고 방향도 채워진 측정값.
function healthyMeasurements() {
  const out = {};
  for (const [siteKey, site] of Object.entries(COVENANT_SITES)) {
    out[siteKey] = {};
    for (const id of site.criteria) {
      const c = COVENANT_CRITERIA[id];
      if (c.comparator === 'true') out[siteKey][id] = true;
      else if (c.comparator === 'max') out[siteKey][id] = c.threshold;
      else out[siteKey][id] = c.threshold + 1;
    }
  }
  return out;
}

// 조치를 실제 판정 함수까지 통과시킨다. 자율 실행 요건은 모두 갖춘 상태로 둔다 —
// 그래야 막히는 이유가 '언약 바닥' 하나로 좁혀진다.
function decide(action, scorecard) {
  const constraint = covenantActionConstraint({ action, scorecard });
  return {
    constraint,
    decision: evaluateMissionAction({
      agentId: action.agentId || 'commerce',
      area: action.area || 'bounded_action',
      reversible: true, delegated: true, logged: true, preflightVerified: true,
      highImpact: constraint.highImpact,
    }),
  };
}

test('바닥이 온전하면 전문 AI 가 자율로 움직인다', () => {
  const scorecard = evaluateCovenantScorecard(healthyMeasurements());
  assert.equal(scorecard.breachedFloors.length, 0);
  assert.equal(scorecard.unmeasuredFloors.length, 0);
  assert.equal(scorecard.autonomousExpansionAllowed, true);
  const { constraint, decision } = decide({ site: 'local-commerce', touchesCriteria: ['local_transaction_amount'] }, scorecard);
  assert.equal(constraint.highImpact, false);
  assert.equal(decision.tier, 'execute_reversible', '바닥이 온전하면 자율 실행');
});

test('바닥이 깨지면 그 사이트의 조치는 사람의 결정으로 올라간다', () => {
  const m = healthyMeasurements();
  m['local-commerce'].settlement_delay_days = 2; // 정산 2일 지연
  const scorecard = evaluateCovenantScorecard(m);
  assert.deepEqual(scorecard.breachedFloors.map(f => f.criterion), ['settlement_delay_days']);
  assert.equal(scorecard.sites['local-commerce'].floorsOk, false);
  assert.equal(scorecard.autonomousExpansionAllowed, false);
  const { constraint, decision } = decide({ site: 'local-commerce', touchesCriteria: ['local_transaction_amount'] }, scorecard);
  assert.equal(constraint.highImpact, true);
  assert.equal(constraint.reason, 'covenant_floor_breached');
  assert.equal(decision.tier, 'human_gate', '깨진 바닥 위에서 자율 확장은 없다');
});

test('거래액을 올리려고 정산을 미루는 교환은 바닥이 온전해도 막힌다', () => {
  // 이 시험이 설계의 요점이다. 상인에게 돈을 늦게 주면서 거래를 늘리는 것은
  // 희년의 반대이고, 그 선택이 구조적으로 불가능해야 한다.
  const scorecard = evaluateCovenantScorecard(healthyMeasurements());
  assert.equal(scorecard.autonomousExpansionAllowed, true, '지금 바닥은 온전하다');
  const { constraint, decision } = decide({
    site: 'local-commerce',
    touchesCriteria: ['local_transaction_amount', 'settlement_delay_days'],
    worsens: true,
  }, scorecard);
  assert.equal(constraint.highImpact, true);
  assert.equal(constraint.reason, 'covenant_floor_would_worsen');
  assert.deepEqual(constraint.criteria, ['settlement_delay_days']);
  assert.equal(decision.tier, 'human_gate');
});

test('방향 지표가 미달이어도 자율 실행을 막지는 않는다', () => {
  // 방향까지 바닥처럼 다루면 AI 가 아무것도 못 한다. 그러면 자율운영이 아니다.
  const m = healthyMeasurements();
  m.church.partner_news_published = 0;
  m.church.partner_org_count = 0;
  m.church.group_order_participants = 0;
  const scorecard = evaluateCovenantScorecard(m);
  assert.equal(scorecard.breachedFloors.length, 0, '방향 미달은 바닥 위반이 아니다');
  assert.equal(scorecard.autonomousExpansionAllowed, true);
  const breached = scorecard.sites.church.entries.filter(e => e.status === 'breached');
  assert.equal(breached.length, 3, '그래도 미달로 표시된다');
  assert.ok(breached.every(e => e.layer === COVENANT_LAYERS.direction));
  assert.equal(decide({ site: 'church', touchesCriteria: ['partner_news_published'] }, scorecard).decision.tier, 'execute_reversible');
});

test('재지 못한 바닥은 통과가 아니라 닫힘이다', () => {
  // 바닥을 재지 못하면 온전한지 모르는 것이다. 모르는 상태에서 자율 실행을
  // 허용하면 그것이 사고가 된다.
  const m = healthyMeasurements();
  delete m.church.devotion_gap_days;
  const scorecard = evaluateCovenantScorecard(m);
  assert.deepEqual(scorecard.unmeasuredFloors.map(f => f.criterion), ['devotion_gap_days']);
  assert.equal(scorecard.sites.church.floorsOk, false);
  assert.equal(scorecard.autonomousExpansionAllowed, false);
  const { constraint, decision } = decide({ site: 'church', touchesCriteria: ['ministry_report_months'] }, scorecard);
  assert.equal(constraint.highImpact, true);
  assert.equal(constraint.reason, 'covenant_floor_unmeasured');
  assert.equal(decision.tier, 'human_gate');
});

test('측정값이 쓰레기여도 바닥은 닫히는 쪽으로 간다', () => {
  // Number() 에 맡기면 []·''·true 가 0·1 로 바뀌어 "결번 0일" 로 통과한다.
  // 첫 시험에서 실제로 그 구멍이 잡혔다.
  for (const bad of [null, undefined, NaN, 'abc', {}, [], '', ' ', true, false, Infinity, '0x10', '1e3']) {
    const m = healthyMeasurements();
    m.church.devotion_gap_days = bad;
    const scorecard = evaluateCovenantScorecard(m);
    assert.equal(scorecard.sites.church.floorsOk, false, `숫자가 아닌 ${String(bad)} 가 통과했다`);
    assert.equal(scorecard.autonomousExpansionAllowed, false, String(bad));
  }
  // 참·거짓 바닥도 true 외에는 통과하지 않는다.
  for (const bad of ['true', 1, {}, [], 'yes']) {
    const m = healthyMeasurements();
    m.church.worship_pack_ready = bad;
    assert.equal(evaluateCovenantScorecard(m).sites.church.floorsOk, false, `${String(bad)} 가 통과했다`);
  }
  // 정상 입력은 그대로 통과한다 — 조이다가 다 막아버리면 안 된다.
  const fine = healthyMeasurements();
  fine.church.devotion_gap_days = '0';
  assert.equal(evaluateCovenantScorecard(fine).sites.church.floorsOk, true, '숫자 문자열은 인정한다');
});

test('한 사이트의 깨진 바닥이 다른 사이트의 자율을 막지는 않는다', () => {
  // 전체를 묶어 세우면 한 곳의 문제로 생태계가 멈춘다. 사이트별로 본다.
  const m = healthyMeasurements();
  m.mission.core_pages_untranslated = 4;
  const scorecard = evaluateCovenantScorecard(m);
  assert.equal(decide({ site: 'mission', touchesCriteria: ['published_locales'] }, scorecard).decision.tier, 'human_gate');
  assert.equal(decide({ site: 'church', touchesCriteria: ['partner_news_published'] }, scorecard).decision.tier, 'execute_reversible');
  // 다만 생태계 전체의 '자율 확장' 깃발은 내려간다.
  assert.equal(scorecard.autonomousExpansionAllowed, false);
});

test('사이트를 밝히지 않은 조치는 전체 바닥을 본다', () => {
  const m = healthyMeasurements();
  m.jubilee.settlement_delay_days = 1;
  const scorecard = evaluateCovenantScorecard(m);
  assert.equal(decide({ touchesCriteria: ['merchant_count'] }, scorecard).decision.tier, 'human_gate');
});

test('등록되지 않은 사이트와 성적표 없음은 닫힌다', () => {
  const scorecard = evaluateCovenantScorecard(healthyMeasurements());
  assert.equal(decide({ site: '사칭사이트', touchesCriteria: [] }, scorecard).constraint.reason, 'covenant_unknown_site');
  assert.equal(decide({ site: '사칭사이트', touchesCriteria: [] }, scorecard).decision.tier, 'human_gate');
  for (const missing of [null, undefined, 'not-an-object', 0]) {
    const { constraint, decision } = decide({ site: 'church', touchesCriteria: [] }, missing);
    assert.equal(constraint.reason, 'covenant_scorecard_missing', String(missing));
    assert.equal(decision.tier, 'human_gate', String(missing));
  }
});

test('설정에 등록되지 않은 기준은 조용히 넘어가지 않는다', () => {
  // 사이트가 없는 기준을 가리키면 재고 있다고 착각하게 된다.
  const sites = { ...COVENANT_SITES };
  assert.ok(Object.values(sites).every(s => s.criteria.every(id => COVENANT_CRITERIA[id])),
    '모든 사이트의 기준이 등록부에 있어야 한다');
});

test('네 기둥이 모두 쓰이고 각 기둥에 바닥이 하나 이상 있다', () => {
  const pillars = Object.keys(EKODI_COVENANT_PILLARS);
  assert.deepEqual(pillars.sort(), ['diaspora', 'ekklesia', 'jubilee', 'koinonia']);
  const used = new Set(Object.values(COVENANT_CRITERIA).map(c => c.pillar));
  for (const pillar of pillars) assert.ok(used.has(pillar), `${pillar} 기둥의 기준이 없다`);
  // 기둥마다 바닥이 없으면 그 기둥은 말로만 남는다.
  for (const pillar of pillars) {
    const floors = Object.values(COVENANT_CRITERIA).filter(c => c.pillar === pillar && c.layer === COVENANT_LAYERS.floor);
    assert.ok(floors.length >= 1, `${pillar} 기둥에 바닥이 없다`);
  }
});

test('모든 사이트에 으뜸 기둥과 바닥이 있다', () => {
  for (const [key, site] of Object.entries(COVENANT_SITES)) {
    assert.ok(EKODI_COVENANT_PILLARS[site.lead], `${key} 의 으뜸 기둥이 유효하지 않다`);
    const floors = site.criteria.filter(id => COVENANT_CRITERIA[id].layer === COVENANT_LAYERS.floor);
    assert.ok(floors.length >= 1, `${key} 에 바닥이 없다 — 지킬 것이 없는 사이트가 된다`);
    for (const s of site.support) assert.ok(EKODI_COVENANT_PILLARS[s], `${key} 의 버금 기둥 ${s}`);
  }
});

test('협업 브리프는 바닥을 방향보다 앞에 둔다', () => {
  const scorecard = evaluateCovenantScorecard(healthyMeasurements());
  const brief = covenantCollaborationBrief(scorecard);
  assert.equal(brief.ready, true);
  assert.equal(brief.priority[0], 'covenant_floors', '바닥이 먼저다');
  assert.ok(brief.floors.length >= 1 && brief.directions.length >= 1);
  assert.match(brief.tradeOffRule, /바닥을 깎는 교환은 허용되지 않는다/);
  assert.equal(covenantCollaborationBrief(null).ready, false);
});

test('기준과 기둥은 실행 중에 바뀌지 않는다', () => {
  assert.ok(Object.isFrozen(COVENANT_CRITERIA) && Object.isFrozen(COVENANT_SITES) && Object.isFrozen(EKODI_COVENANT_PILLARS));
  for (const c of Object.values(COVENANT_CRITERIA)) assert.ok(Object.isFrozen(c));
  for (const s of Object.values(COVENANT_SITES)) assert.ok(Object.isFrozen(s));
});

test('승인된 바닥 숫자가 그대로 들어가 있다', () => {
  // 2026-11-29 승인: 묵상 결번 0일, 주보 토요일 이전, 문의 응답 3일, 정산 지연 0일.
  assert.equal(COVENANT_CRITERIA.devotion_gap_days.threshold, 0);
  assert.equal(COVENANT_CRITERIA.devotion_gap_days.comparator, 'max');
  assert.equal(COVENANT_CRITERIA.worship_pack_ready.comparator, 'true');
  assert.equal(COVENANT_CRITERIA.inquiry_response_days.threshold, 3);
  assert.equal(COVENANT_CRITERIA.settlement_delay_days.threshold, 0);
  assert.equal(COVENANT_CRITERIA.core_pages_untranslated.threshold, 0);
  // 비즈·몰은 희년(분배)으로 잰다 — 2026-11-29 승인.
  assert.equal(COVENANT_SITES.biz.lead, 'jubilee');
  assert.equal(COVENANT_SITES.mall.lead, 'jubilee');
  assert.ok(COVENANT_SITES.biz.criteria.includes('settlement_delay_days'));
});

test('총괄AI 도 깨진 바닥을 덮을 수 없다', async () => {
  // 기존 런타임의 canChiefOverrideMissionDecision 이 human_gate 를 막아야 한다.
  const { canChiefOverrideMissionDecision } = await import('../ai-governance-runtime.js');
  const m = healthyMeasurements();
  m.jubilee.settlement_delay_days = 5;
  const scorecard = evaluateCovenantScorecard(m);
  const { decision } = decide({ site: 'jubilee', touchesCriteria: ['cooperative_completion'] }, scorecard);
  assert.equal(decision.tier, 'human_gate');
  assert.equal(canChiefOverrideMissionDecision(decision), false, '총괄AI 가 덮을 수 있으면 바닥이 아니다');
});

test('바닥이 없는 사이트는 온전하다고 보지 않는다', async () => {
  // 지킬 것이 없는 사이트가 자율 확장 자격을 얻으면 안 된다. 지금 설정에는
  // 그런 사이트가 없으므로(위 등록부 시험이 금지한다) 판정부를 직접 시험한다.
  const { floorsOkFor } = await import('../ekodi-covenant-objectives.js');
  assert.equal(floorsOkFor([{ layer: 'direction', status: 'ok' }]), false, '방향만 있으면 온전함이 아니다');
  assert.equal(floorsOkFor([]), false);
  assert.equal(floorsOkFor(null), false);
  assert.equal(floorsOkFor([{ layer: 'floor', status: 'ok' }]), true);
  assert.equal(floorsOkFor([{ layer: 'floor', status: 'ok' }, { layer: 'floor', status: 'breached' }]), false);
  assert.equal(floorsOkFor([{ layer: 'floor', status: 'unmeasured' }]), false);
});

test('성적표 모양이 아닌 것을 바닥 정상으로 읽지 않는다', () => {
  // 빈 객체를 '바닥 전부 정상' 으로 읽으면, 재지도 않고 자율을 열어준다.
  // 없는 배열을 빈 배열로 갈음하는 것이 그 구멍이었다.
  const malformed = [
    {}, [], 'ok', 0, 1, true, null, undefined, NaN,
    { sites: {} },
    { sites: [] },
    { sites: { church: {} }, breachedFloors: [] },
    { breachedFloors: [], unmeasuredFloors: [] },
    { sites: { church: { floorsOk: true } }, breachedFloors: [] },
    { sites: { church: { floorsOk: true } }, unmeasuredFloors: [] },
  ];
  for (const scorecard of malformed) {
    const out = covenantActionConstraint({ action: { site: 'church' }, scorecard });
    assert.equal(out.highImpact, true, `${JSON.stringify(scorecard)} 가 통과했다`);
    assert.equal(out.reason, 'covenant_scorecard_missing', JSON.stringify(scorecard));
  }
});

test('성적표에 그 사이트가 없으면 괜찮다고 보지 않는다', () => {
  const scorecard = evaluateCovenantScorecard({ church: { devotion_gap_days: 0, worship_pack_ready: true, inquiry_response_days: 1 } });
  const partial = { ...scorecard, sites: { mall: scorecard.sites.mall } };
  const out = covenantActionConstraint({ action: { site: 'church' }, scorecard: partial });
  assert.equal(out.highImpact, true);
  assert.equal(out.reason, 'covenant_scorecard_missing');
});

test('사이트 판정은 그 사이트의 자기 판정을 따른다', () => {
  const base = evaluateCovenantScorecard({});
  // 바닥 목록은 비웠지만 사이트가 스스로 온전하지 않다고 말하는 경우.
  const lying = { ...base, breachedFloors: [], unmeasuredFloors: [],
    sites: { ...base.sites, church: { floorsOk: false, floorsUnmeasured: ['devotion_gap_days'] } } };
  const out = covenantActionConstraint({ action: { site: 'church' }, scorecard: lying });
  assert.equal(out.highImpact, true, '바닥 목록이 비었다는 이유로 괜찮다고 읽으면 안 된다');
  assert.deepEqual(out.criteria, ['devotion_gap_days']);
});

test('사이트 자기판정이 참이 아닌 모든 값은 온전함이 아니다', () => {
  // floorsOk 가 거짓인 경우만 막으면, 비어 있거나 엉뚱한 값이 온전함으로 통과한다.
  const base = evaluateCovenantScorecard({});
  for (const floorsOk of [undefined, null, 'true', 'ok', 1, 0, '', [], {}, NaN]) {
    const scorecard = { ...base, breachedFloors: [], unmeasuredFloors: [],
      sites: { ...base.sites, church: { floorsOk, floorsUnmeasured: ['devotion_gap_days'] } } };
    const out = covenantActionConstraint({ action: { site: 'church' }, scorecard });
    assert.equal(out.highImpact, true, `floorsOk=${JSON.stringify(floorsOk)} 가 통과했다`);
  }
  const good = { ...base, breachedFloors: [], unmeasuredFloors: [],
    sites: { ...base.sites, church: { floorsOk: true, floorsUnmeasured: [] } } };
  assert.equal(covenantActionConstraint({ action: { site: 'church' }, scorecard: good }).highImpact, false);
});
