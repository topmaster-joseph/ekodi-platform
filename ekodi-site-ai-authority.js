// 에코디 사이트AI 재량·권한 범위와 협업 경로.
//
// 2026-12-06 지시: 에코디(총괄AI) 지휘로 사이트AI와 협업해, 각자의 재량과 권한의
// 범위를 정하고 협업할 수 있게 한다.
//
// 이미 있는 것 위에 얹는다. 다시 만들지 않는다.
//   ekodi-site-ai-attestation.js   — 사이트AI 신원(서명 심장박동, 120초)
//   ekodi-site-ai-fleet-readonly.js — 함대 관측(상태 투영)
//   ekodi-site-ai-intent-preview.js — 행위 종류별 사람 승인 경계, 제안 전용
//   ai-governance-runtime.js        — 총괄AI·전문AI 16종, 네 등급 판정
//   ekodi-covenant-objectives.js    — 네 기둥의 바닥·방향
//
// 빠져 있던 것 셋을 채운다.
//   1. 사이트 성격에 따라 재량이 달라야 한다. 교회 연혁의 'update' 와 몰의
//      'update' 는 같은 무게가 아니다.
//   2. 언약 바닥이 참조되어야 한다. 자기 사이트의 바닥이 깨졌는데 그 사이트의
//      AI 가 계속 자율로 움직이면, 바닥은 장식이 된다.
//   3. 협업을 요청할 경로가 있어야 한다. 사이트AI 가 전문AI 를 직접 부르지 않고
//      총괄AI 를 거치며, 무엇을 보여주고 무엇을 보여주지 않는지 정해져야 한다.
//
// 이 모듈은 기존 판정을 느슨하게 만들지 않는다. 더 좁히기만 한다 —
// intent-preview 가 사람 승인을 요구하는 행위를 이 모듈이 자율로 바꾸는 일은 없고,
// 그 불변식은 시험이 원본 목록과 대조해 지킨다.

import { COVENANT_SITES, covenantActionConstraint } from './ekodi-covenant-objectives.js';

export const SITE_AI_AUTHORITY_CONTRACT = 'ekodi.site-ai.authority.v1';

export const AUTHORITY_LEVELS = Object.freeze({
  autonomous: 'autonomous',      // 사이트AI 가 혼자 한다(되돌릴 수 있는 범위)
  orchestrator: 'orchestrator',  // 총괄AI 가 판단한다
  owner: 'owner',                // 목사님이 결정한다
  refused: 'refused',            // 하지 않는다
});

// 사이트 성격별 재량 묶음. 'autonomous' 에는 되돌릴 수 있고 자기 사이트 안에서
// 끝나는 행위만 둔다. 금전 사이트는 글 사이트와 같은 재량을 갖지 않는다.
export const DISCRETION_PROFILES = Object.freeze({
  // 글·안내 중심(교회·선교회·출판). 초안과 수선까지 혼자, 공개는 사람.
  content: Object.freeze({
    ko: '글·안내',
    autonomous: Object.freeze(['observe', 'draft', 'repair']),
    orchestrator: Object.freeze(['create', 'update']),
    owner: Object.freeze(['publish', 'delete', 'change_permissions', 'release']),
    refused: Object.freeze(['bulk_delete', 'billing_commitment', 'secrets', 'robot_actuate']),
  }),
  // 사람이 모이는 곳(소통센터·동문회·탄원). 사람 사이의 일이 걸리므로 create 도 총괄.
  community: Object.freeze({
    ko: '사람 모임',
    autonomous: Object.freeze(['observe', 'draft']),
    orchestrator: Object.freeze(['repair', 'create', 'update']),
    owner: Object.freeze(['publish', 'delete', 'change_permissions', 'release']),
    refused: Object.freeze(['bulk_delete', 'billing_commitment', 'secrets', 'robot_actuate']),
  }),
  // 금전이 흐르는 곳(비즈·몰·지역상권·협동조합). 보기와 초안만 혼자.
  // 고치는 일조차 총괄을 거친다 — 금전 화면의 'update' 는 돈의 흐름을 바꾼다.
  money: Object.freeze({
    ko: '금전',
    autonomous: Object.freeze(['observe', 'draft']),
    // 소유자 결정 2026-12-12: 만들기·수정·수선은 총괄AI 가 승인한다.
    //
    // 그 전에는 orchestrator 가 비어 있어, 매장·사업체 사이트의 글 한 줄 수정도
    // 최고관리자에게 올라갔다. 올라오는 건수가 많아지면 보지 못하게 되고, 보지
    // 못하면 아무것도 진행되지 않는다 — 가장 안전해 보이는 설정이 실제로는
    // 사이트를 멈춰 세웠다.
    //
    // 권한 경계는 넓어지지 않았다. intent-preview 가 사람 승인을 요구하는 행위
    // (publish, delete, change_permissions, release, bulk_delete,
    //  billing_commitment, secrets, robot_actuate)는 그대로 사람 쪽에 남는다.
    // 아래 owner·refused 가 그 목록과 일치하며,
    // test/ekodi-site-ai-authority.test.mjs 가 그 일치를 고정한다.
    orchestrator: Object.freeze(['create', 'update', 'repair']),
    owner: Object.freeze(['publish', 'delete', 'change_permissions', 'release']),
    refused: Object.freeze(['bulk_delete', 'billing_commitment', 'secrets', 'robot_actuate']),
  }),
});

// 사이트AI 등록부. 언약 기준(COVENANT_SITES)과 같은 열쇠를 쓴다 — 두 층이
// 어긋나면 한쪽이 재는 것을 다른 쪽이 모르게 된다.
export const SITE_AI_SCOPE = Object.freeze({
  church: Object.freeze({ ko: '에코디교회', profile: 'content', collaboratesWith: Object.freeze(['ministry', 'community']) }),
  mission: Object.freeze({ ko: '에코디선교회', profile: 'content', collaboratesWith: Object.freeze(['ministry', 'community', 'marketing']) }),
  books: Object.freeze({ ko: '에코디출판', profile: 'content', collaboratesWith: Object.freeze(['books', 'marketing']) }),
  seonammedi: Object.freeze({ ko: '서남권국립의대 소통센터', profile: 'community', collaboratesWith: Object.freeze(['community', 'marketing']) }),
  'local-commerce': Object.freeze({ ko: '청계면 지역상권', profile: 'money', collaboratesWith: Object.freeze(['commerce', 'finance', 'marketing']) }),
  jubilee: Object.freeze({ ko: '희년세상협동조합', profile: 'money', collaboratesWith: Object.freeze(['commerce', 'finance']) }),
  open: Object.freeze({ ko: '열린유통협동조합', profile: 'money', collaboratesWith: Object.freeze(['commerce', 'finance']) }),
  biz: Object.freeze({ ko: '에코디비즈', profile: 'money', collaboratesWith: Object.freeze(['commerce', 'finance', 'marketing']) }),
  mall: Object.freeze({ ko: '에코디몰', profile: 'money', collaboratesWith: Object.freeze(['commerce', 'finance', 'marketing']) }),
});

const LEVEL_ORDER = Object.freeze(['autonomous', 'orchestrator', 'owner', 'refused']);
const stricter = (a, b) => (LEVEL_ORDER.indexOf(a) >= LEVEL_ORDER.indexOf(b) ? a : b);

function baseLevel(profile, action) {
  if (profile.refused.includes(action)) return AUTHORITY_LEVELS.refused;
  if (profile.owner.includes(action)) return AUTHORITY_LEVELS.owner;
  if (profile.orchestrator.includes(action)) return AUTHORITY_LEVELS.orchestrator;
  if (profile.autonomous.includes(action)) return AUTHORITY_LEVELS.autonomous;
  // 묶음에 없는 행위는 재량이 정의되지 않은 것이다. 모르는 것을 허용하지 않는다.
  return AUTHORITY_LEVELS.owner;
}

/**
 * 사이트AI 한 건의 재량을 판정한다. 결과는 기존 intent-preview 보다 느슨해질 수
 * 없다 — 이 모듈은 좁히는 쪽으로만 작동한다.
 */
export function resolveSiteAiAuthority({ siteId, action, scorecard = null, crossSite = false, material = false } = {}) {
  const site = SITE_AI_SCOPE[String(siteId || '').trim()];
  if (!site) {
    return Object.freeze({
      contract: SITE_AI_AUTHORITY_CONTRACT, siteId: String(siteId || '') || null,
      level: AUTHORITY_LEVELS.owner, reason: 'unregistered_site',
      profile: null, covenantReason: null, executionAuthorized: false,
    });
  }
  const profile = DISCRETION_PROFILES[site.profile];
  let level = baseLevel(profile, String(action || '').trim());
  let reason = 'profile_' + site.profile;

  // 자기 사이트 밖을 건드리는 일은 사이트AI 의 재량이 아니다. 총괄AI 가 받는다.
  if (crossSite === true && level === AUTHORITY_LEVELS.autonomous) {
    level = AUTHORITY_LEVELS.orchestrator;
    reason = 'cross_site_requires_orchestrator';
  }
  // 되돌릴 수 없거나 사용자 권리를 줄이는 일은 사람에게 간다.
  if (material === true) {
    level = stricter(level, AUTHORITY_LEVELS.owner);
    reason = 'material_change';
  }

  // 언약 바닥. 깨졌거나 재지 못했으면 그 사이트의 자율은 멈춘다.
  const covenant = covenantActionConstraint({ action: { site: siteId }, scorecard });
  if (covenant.highImpact === true) {
    level = stricter(level, AUTHORITY_LEVELS.owner);
    reason = covenant.reason;
  }

  return Object.freeze({
    contract: SITE_AI_AUTHORITY_CONTRACT,
    siteId: site ? String(siteId) : null,
    ko: site.ko,
    profile: site.profile,
    profileKo: profile.ko,
    action: String(action || '').trim() || null,
    level,
    reason,
    covenantReason: covenant.reason,
    collaboratesWith: site.collaboratesWith,
    // 이 모듈은 실행을 허가하지 않는다. 기존 계약과 같은 자리를 지킨다.
    executionAuthorized: false,
    finalHumanGateDeterminedByOrchestrator: true,
  });
}

/**
 * 사이트AI 가 전문AI 의 도움을 청하는 경로. 직접 부르지 않고 총괄AI 를 거친다.
 * 무엇을 보여주고 무엇을 보여주지 않는지 여기서 정해진다.
 */
export function planSiteAiCollaboration({ siteId, specialist, need = '', scorecard = null } = {}) {
  const site = SITE_AI_SCOPE[String(siteId || '').trim()];
  const specialistId = String(specialist || '').trim();
  if (!site) return Object.freeze({ contract: SITE_AI_AUTHORITY_CONTRACT, allowed: false, reason: 'unregistered_site' });
  if (!site.collaboratesWith.includes(specialistId)) {
    // 아무 전문AI 나 부를 수 있으면 사이트 경계가 사라진다.
    return Object.freeze({
      contract: SITE_AI_AUTHORITY_CONTRACT, allowed: false, reason: 'specialist_out_of_scope',
      siteId: String(siteId), specialist: specialistId, permitted: site.collaboratesWith,
    });
  }
  const covenant = covenantActionConstraint({ action: { site: siteId }, scorecard });
  return Object.freeze({
    contract: SITE_AI_AUTHORITY_CONTRACT,
    allowed: true,
    siteId: String(siteId),
    ko: site.ko,
    specialist: specialistId,
    need: String(need || '').trim().slice(0, 200),
    // 총괄AI 를 거친다. 사이트AI 가 전문AI 를 직접 실행시키지 않는다.
    route: Object.freeze(['site_ai', 'ekodi_orchestrator', specialistId]),
    // 공유하는 것: 자기 사이트의 언약 성적표와 필요. 공유하지 않는 것: 다른
    // 테넌트의 자료, 개인정보, 원문 지시.
    shares: Object.freeze(['own_site_covenant_scorecard', 'stated_need', 'own_site_public_signals']),
    withholds: Object.freeze(['other_tenant_data', 'personal_data', 'raw_instructions', 'model_output_verbatim']),
    // 바닥이 깨진 사이트는 도움을 받아 '확장' 하는 것이 아니라 바닥을 먼저 고친다.
    purpose: covenant.highImpact === true ? 'restore_floor_first' : 'raise_direction',
    covenantReason: covenant.reason,
    executionAuthorized: false,
  });
}

/**
 * 총괄AI 가 한 장으로 보는 사이트별 재량 지도. 사람이 읽을 수 있어야 한다 —
 * 누가 무엇을 혼자 할 수 있는지 목사님이 확인하지 못하면 위임이 아니다.
 */
export function describeSiteAiAuthorityMap() {
  const sites = Object.entries(SITE_AI_SCOPE).map(([siteId, site]) => {
    const profile = DISCRETION_PROFILES[site.profile];
    return Object.freeze({
      siteId, ko: site.ko, profile: site.profile, profileKo: profile.ko,
      autonomous: profile.autonomous, orchestrator: profile.orchestrator,
      owner: profile.owner, refused: profile.refused,
      collaboratesWith: site.collaboratesWith,
      covenantLead: COVENANT_SITES[siteId]?.lead || null,
    });
  });
  return Object.freeze({
    contract: SITE_AI_AUTHORITY_CONTRACT,
    sites: Object.freeze(sites),
    rules: Object.freeze([
      '사이트AI 는 자기 사이트 안에서만 자율로 움직인다.',
      '자기 사이트의 언약 바닥이 깨졌거나 재지 못했으면 자율은 멈춘다.',
      '전문AI 는 총괄AI 를 거쳐 부른다. 직접 실행시키지 않는다.',
      '금전 사이트는 보기와 초안만 자율이다.',
      '되돌릴 수 없는 일과 권리를 줄이는 일은 목사님이 결정한다.',
    ]),
  });
}
