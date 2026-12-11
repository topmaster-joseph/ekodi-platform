import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  SITE_AI_AUTHORITY_CONTRACT, AUTHORITY_LEVELS, DISCRETION_PROFILES, SITE_AI_SCOPE,
  resolveSiteAiAuthority, planSiteAiCollaboration, describeSiteAiAuthorityMap,
} from '../ekodi-site-ai-authority.js';
import { COVENANT_SITES, evaluateCovenantScorecard } from '../ekodi-covenant-objectives.js';

// 바닥을 모두 통과하는 성적표. 재량 판정만 남기기 위한 바탕이다.
const FLOOR_OK = Object.freeze({
  devotion_gap_days: 0, worship_pack_ready: true, inquiry_response_days: 1,
  core_pages_untranslated: 0, settlement_delay_days: 0,
});
function okScorecard(overrides = {}) {
  const measurements = {};
  for (const siteKey of Object.keys(COVENANT_SITES)) {
    measurements[siteKey] = { ...FLOOR_OK, ...(overrides[siteKey] || {}) };
  }
  return evaluateCovenantScorecard(measurements);
}
const level = (args) => resolveSiteAiAuthority(args).level;

// ── 사이트 성격에 따라 재량이 다르다 ──────────────────────────────────────────

test('글 사이트의 AI 는 수선을 혼자 한다', () => {
  assert.equal(level({ siteId: 'church', action: 'repair', scorecard: okScorecard() }), AUTHORITY_LEVELS.autonomous);
});

test('사람 모임 사이트의 AI 는 수선도 총괄AI 를 거친다', () => {
  assert.equal(level({ siteId: 'seonammedi', action: 'repair', scorecard: okScorecard() }), AUTHORITY_LEVELS.orchestrator);
});

test('금전 사이트의 AI 는 고치는 일조차 혼자 하지 않는다', () => {
  // 소유자 결정 2026-12-12 로 만들기·수정·수선이 총괄AI 승인으로 내려왔다.
  // 핵심은 그대로다 — 금전 사이트의 AI 는 그 일을 '혼자' 하지 않는다.
  for (const siteId of ['mall', 'biz', 'jubilee', 'open', 'local-commerce']) {
    for (const action of ['create', 'update', 'repair']) {
      const got = level({ siteId, action, scorecard: okScorecard() });
      assert.notEqual(got, AUTHORITY_LEVELS.autonomous, siteId + '/' + action + ' 이 자율로 샜다');
      assert.equal(got, AUTHORITY_LEVELS.orchestrator, siteId + '/' + action);
    }
    // 사람 승인이 필요한 행위는 내려오지 않았다.
    for (const action of ['publish', 'delete', 'change_permissions', 'release']) {
      assert.equal(level({ siteId, action, scorecard: okScorecard() }), AUTHORITY_LEVELS.owner, siteId + '/' + action);
    }
  }
});

test('금전 묶음에서 사람 쪽에 남는 행위는 intent-preview 의 사람 승인 목록과 일치한다', () => {
  // 목록을 손으로 적지 않는다. intent-preview 가 사람 승인을 요구하는 행위 중
  // 금전 묶음이 분류한 것은 모두 owner 또는 refused 여야 한다 — 하나라도
  // 총괄·자율로 내려오면 이 시험이 깨진다.
  const human = setFromPreviewSource('HUMAN');
  const money = DISCRETION_PROFILES.money;
  for (const action of human) {
    assert.ok(money.owner.includes(action) || money.refused.includes(action),
      '금전 묶음이 사람 승인 행위 ' + action + ' 를 사람 쪽에 두지 않았다');
  }
});

test('보기와 초안은 모든 사이트에서 자율이다', () => {
  for (const siteId of Object.keys(SITE_AI_SCOPE)) {
    for (const action of ['observe', 'draft']) {
      assert.equal(level({ siteId, action, scorecard: okScorecard() }), AUTHORITY_LEVELS.autonomous, `${siteId}/${action}`);
    }
  }
});

// ── 모르는 것은 열어주지 않는다 ───────────────────────────────────────────────

test('등록되지 않은 사이트는 사람에게 간다', () => {
  const out = resolveSiteAiAuthority({ siteId: 'unknown-site', action: 'observe', scorecard: okScorecard() });
  assert.equal(out.level, AUTHORITY_LEVELS.owner);
  assert.equal(out.reason, 'unregistered_site');
});

test('빈 사이트 이름도 사람에게 간다', () => {
  for (const siteId of [undefined, null, '', '   ', 0, {}, []]) {
    assert.equal(level({ siteId, action: 'observe', scorecard: okScorecard() }), AUTHORITY_LEVELS.owner, String(siteId));
  }
});

test('재량 묶음에 없는 행위는 자율이 아니다', () => {
  for (const action of ['teleport', '', undefined, null, 'OBSERVE', 'observe;drop']) {
    const out = resolveSiteAiAuthority({ siteId: 'church', action, scorecard: okScorecard() });
    assert.notEqual(out.level, AUTHORITY_LEVELS.autonomous, String(action));
  }
});

test('공백이 붙은 등록 행위는 다듬어서 받는다', () => {
  assert.equal(level({ siteId: 'church', action: '  repair  ', scorecard: okScorecard() }), AUTHORITY_LEVELS.autonomous);
});

// ── 사이트 경계와 되돌릴 수 없는 일 ───────────────────────────────────────────

test('자기 사이트 밖을 건드리면 총괄AI 가 받는다', () => {
  const out = resolveSiteAiAuthority({ siteId: 'church', action: 'repair', crossSite: true, scorecard: okScorecard() });
  assert.equal(out.level, AUTHORITY_LEVELS.orchestrator);
  assert.equal(out.reason, 'cross_site_requires_orchestrator');
});

test('crossSite 는 이미 더 엄한 등급을 느슨하게 만들지 않는다', () => {
  assert.equal(level({ siteId: 'church', action: 'publish', crossSite: true, scorecard: okScorecard() }), AUTHORITY_LEVELS.owner);
  assert.equal(level({ siteId: 'church', action: 'bulk_delete', crossSite: true, scorecard: okScorecard() }), AUTHORITY_LEVELS.refused);
});

test('crossSite 는 참값일 때만 작동한다', () => {
  for (const crossSite of ['true', 1, {}, [], 'yes']) {
    assert.equal(level({ siteId: 'church', action: 'repair', crossSite, scorecard: okScorecard() }), AUTHORITY_LEVELS.autonomous, String(crossSite));
  }
});

test('되돌릴 수 없는 일은 목사님이 결정한다', () => {
  const out = resolveSiteAiAuthority({ siteId: 'church', action: 'repair', material: true, scorecard: okScorecard() });
  assert.equal(out.level, AUTHORITY_LEVELS.owner);
  assert.equal(out.reason, 'material_change');
});

test('material 은 참값일 때만 작동한다', () => {
  for (const material of ['true', 1, {}, []]) {
    assert.equal(level({ siteId: 'church', action: 'repair', material, scorecard: okScorecard() }), AUTHORITY_LEVELS.autonomous, String(material));
  }
});

test('material 은 거부된 행위를 사람 승인으로 승격시키지 않는다', () => {
  assert.equal(level({ siteId: 'church', action: 'secrets', material: true, scorecard: okScorecard() }), AUTHORITY_LEVELS.refused);
});

// ── 언약 바닥이 재량을 좁힌다 ────────────────────────────────────────────────

test('자기 사이트의 바닥이 깨지면 자율은 멈춘다', () => {
  const scorecard = okScorecard({ church: { devotion_gap_days: 3 } });
  const out = resolveSiteAiAuthority({ siteId: 'church', action: 'repair', scorecard });
  assert.equal(out.level, AUTHORITY_LEVELS.owner);
  assert.equal(out.covenantReason, 'covenant_floor_breached');
});

test('바닥을 재지 못했으면 자율은 멈춘다', () => {
  const scorecard = okScorecard({ church: { worship_pack_ready: undefined } });
  const out = resolveSiteAiAuthority({ siteId: 'church', action: 'observe', scorecard });
  assert.equal(out.level, AUTHORITY_LEVELS.owner);
  assert.equal(out.covenantReason, 'covenant_floor_unmeasured');
});

test('성적표가 없으면 자율은 멈춘다', () => {
  for (const scorecard of [null, undefined, {}, 'ok', []]) {
    const out = resolveSiteAiAuthority({ siteId: 'church', action: 'observe', scorecard });
    assert.equal(out.level, AUTHORITY_LEVELS.owner, String(scorecard));
  }
});

test('다른 사이트의 바닥이 깨진 것은 이 사이트의 재량을 건드리지 않는다', () => {
  const scorecard = okScorecard({ mall: { settlement_delay_days: 9 } });
  assert.equal(level({ siteId: 'church', action: 'repair', scorecard }), AUTHORITY_LEVELS.autonomous);
  assert.equal(level({ siteId: 'mall', action: 'observe', scorecard }), AUTHORITY_LEVELS.owner);
});

test('바닥이 모두 괜찮으면 재량은 그대로 남는다', () => {
  const out = resolveSiteAiAuthority({ siteId: 'church', action: 'repair', scorecard: okScorecard() });
  assert.equal(out.level, AUTHORITY_LEVELS.autonomous);
  assert.equal(out.covenantReason, 'covenant_floors_ok');
});

// ── 협업 경로 ────────────────────────────────────────────────────────────────

test('협업은 반드시 총괄AI 를 거친다', () => {
  const plan = planSiteAiCollaboration({ siteId: 'mall', specialist: 'marketing', need: '노출 개선', scorecard: okScorecard() });
  assert.equal(plan.allowed, true);
  assert.deepEqual(plan.route, ['site_ai', 'ekodi_orchestrator', 'marketing']);
  assert.equal(plan.executionAuthorized, false);
});

test('등록된 범위 밖의 전문AI 는 부를 수 없다', () => {
  const plan = planSiteAiCollaboration({ siteId: 'church', specialist: 'finance', scorecard: okScorecard() });
  assert.equal(plan.allowed, false);
  assert.equal(plan.reason, 'specialist_out_of_scope');
});

test('등록되지 않은 사이트는 협업을 시작할 수 없다', () => {
  assert.equal(planSiteAiCollaboration({ siteId: 'nope', specialist: 'marketing' }).allowed, false);
});

test('협업에서 다른 테넌트 자료와 개인정보는 공유하지 않는다', () => {
  const plan = planSiteAiCollaboration({ siteId: 'mall', specialist: 'commerce', scorecard: okScorecard() });
  for (const withheld of ['other_tenant_data', 'personal_data']) {
    assert.ok(plan.withholds.includes(withheld), withheld);
    assert.ok(!plan.shares.includes(withheld), withheld);
  }
});

test('바닥이 깨진 사이트의 협업은 확장이 아니라 바닥 복구다', () => {
  const broken = okScorecard({ mall: { settlement_delay_days: 5 } });
  assert.equal(planSiteAiCollaboration({ siteId: 'mall', specialist: 'marketing', scorecard: broken }).purpose, 'restore_floor_first');
  assert.equal(planSiteAiCollaboration({ siteId: 'mall', specialist: 'marketing', scorecard: okScorecard() }).purpose, 'raise_direction');
});

test('필요 설명은 길이를 제한해 받는다', () => {
  const plan = planSiteAiCollaboration({ siteId: 'mall', specialist: 'marketing', need: 'ㄱ'.repeat(500), scorecard: okScorecard() });
  assert.equal(plan.need.length, 200);
});

// ── 기존 경계와 어긋나지 않는다(표류 방지) ────────────────────────────────────

function setFromPreviewSource(name) {
  const source = readFileSync(new URL('../ekodi-site-ai-intent-preview.js', import.meta.url), 'utf8');
  const match = source.match(new RegExp(`const ${name}=new Set\\(\\[([^\\]]*)\\]\\)`));
  assert.ok(match, `${name} 집합을 intent-preview 에서 찾지 못했다`);
  return match[1].split(',').map(part => part.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
}

test('intent-preview 가 사람 승인을 요구하는 행위를 이 층이 자율로 바꾸지 않는다', () => {
  const human = setFromPreviewSource('HUMAN');
  assert.ok(human.length > 0);
  for (const [key, profile] of Object.entries(DISCRETION_PROFILES)) {
    for (const action of profile.autonomous) {
      assert.ok(!human.includes(action), `${key} 묶음이 사람 승인 행위 ${action} 를 자율로 두었다`);
    }
    for (const action of profile.orchestrator) {
      assert.ok(!human.includes(action), `${key} 묶음이 사람 승인 행위 ${action} 를 총괄 재량으로 두었다`);
    }
  }
});

test('intent-preview 가 자동 실행을 금지한 행위는 모두 거부된다', () => {
  const noAuto = setFromPreviewSource('NO_AUTO');
  assert.ok(noAuto.length > 0);
  for (const [key, profile] of Object.entries(DISCRETION_PROFILES)) {
    for (const action of noAuto) {
      assert.ok(profile.refused.includes(action), `${key} 묶음이 ${action} 를 거부하지 않는다`);
    }
  }
});

test('intent-preview 의 모든 행위가 모든 묶음에서 분류되어 있다', () => {
  const actions = setFromPreviewSource('ACTIONS');
  assert.ok(actions.length > 0);
  for (const [key, profile] of Object.entries(DISCRETION_PROFILES)) {
    const covered = [...profile.autonomous, ...profile.orchestrator, ...profile.owner, ...profile.refused];
    assert.equal(new Set(covered).size, covered.length, `${key} 묶음에 같은 행위가 두 번 들어 있다`);
    for (const action of actions) {
      assert.ok(covered.includes(action), `${key} 묶음이 ${action} 를 분류하지 않았다`);
    }
  }
});

test('사이트AI 등록부와 언약 기준이 같은 사이트를 본다', () => {
  assert.deepEqual(Object.keys(SITE_AI_SCOPE).sort(), Object.keys(COVENANT_SITES).sort());
});

test('등록된 성격 묶음만 쓴다', () => {
  for (const [siteId, site] of Object.entries(SITE_AI_SCOPE)) {
    assert.ok(DISCRETION_PROFILES[site.profile], `${siteId} 의 묶음 ${site.profile} 이 없다`);
    assert.ok(Array.isArray(site.collaboratesWith) && site.collaboratesWith.length > 0, siteId);
  }
});

// ── 이 층은 아무것도 승인하지 않는다 ─────────────────────────────────────────

test('어떤 판정도 실행을 허가하지 않는다', () => {
  for (const siteId of [...Object.keys(SITE_AI_SCOPE), 'unknown-site']) {
    for (const action of ['observe', 'publish', 'secrets']) {
      const out = resolveSiteAiAuthority({ siteId, action, scorecard: okScorecard() });
      assert.equal(out.executionAuthorized, false, `${siteId}/${action}`);
      assert.equal(out.contract, SITE_AI_AUTHORITY_CONTRACT);
    }
  }
});

test('판정 결과는 바꿀 수 없다', () => {
  const out = resolveSiteAiAuthority({ siteId: 'church', action: 'observe', scorecard: okScorecard() });
  assert.throws(() => { out.level = AUTHORITY_LEVELS.autonomous; }, TypeError);
  const plan = planSiteAiCollaboration({ siteId: 'mall', specialist: 'marketing', scorecard: okScorecard() });
  assert.throws(() => { plan.allowed = true; }, TypeError);
});

test('재량 지도는 사이트마다 네 등급과 언약 기둥을 함께 보여준다', () => {
  const map = describeSiteAiAuthorityMap();
  assert.equal(map.sites.length, Object.keys(SITE_AI_SCOPE).length);
  assert.ok(map.rules.length >= 5);
  for (const row of map.sites) {
    assert.ok(row.ko && row.profileKo, row.siteId);
    assert.ok(row.covenantLead, `${row.siteId} 의 주 기둥이 비었다`);
    assert.ok(row.autonomous.length > 0 && row.refused.length > 0, row.siteId);
  }
});
