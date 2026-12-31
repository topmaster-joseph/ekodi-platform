// 에코디 사이트별AI 명부 — 이름·기억·보고·지시 (EKODI-SITE-AI-ROSTER-001)
//
// 소유자 지시 2026-12-11: "사이트별AI는 반드시 있어야 돼. 중앙AI와 다양한 모듈AI들과
// 협업하고 최고관리자 2명에게 보고하거나 지시를 받을 수 있어야 되니까."
//
// 2026-12-11 측정으로 드러난 것
//
//   · 개선 고리는 이미 돈다. ekodi-site-improvement-scheduler.js 가 저트래픽 시간대에
//     사이트를 집어 개선 과제를 띄우고, 바뀐 파일을 검사하고, 운영 링크까지 확인한다.
//   · 그런데 사이트별AI 는 없다. 상태가 ekodi_site_improvement_state 싱글톤 한 줄
//     (cursor_index, last_site_id)이다. 중앙 작업자 하나가 사이트를 돌아가며 고친다.
//     사이트마다 제 이름도, 제 기억도, 쌓인 노하우도 없다.
//   · 보고 경로가 없다. 개선 스케줄러에 최고관리자 언급이 0건이다. 고리는 도는데
//     아무도 보고받지 못한다.
//   · 지시 경로가 없다. 최고관리자가 특정 사이트의 AI 에게 무엇을 하라고 말할 자리가
//     없다. 순번이 유일한 선택 기준이다.
//   · '사이트' 라는 말이 두 층에서 다른 것을 가리킨다. 개선 등록부
//     (site-lifecycle-registry.json)는 고객·조직 사이트 13개를, 권한층
//     (ekodi-site-ai-authority.js)은 언약 기둥이 걸린 에코디 서비스 9개를 가리킨다.
//     두 집합은 느슨하게만 겹친다.
//
// 이 모듈이 채우는 것 — 엔진이 아니라 관계다.
//
//   이름   사이트마다 하나의 AI 가 제 이름으로 선다. 순번이 아니라 주체다.
//   기억   무엇을 해보고 무엇이 되었는지 증거와 함께 쌓인다. 증거 없는 기억은 안 쌓는다.
//   보고   네 가지를 최고관리자에게 올린다: 본 것 · 한 것 · 제안 · 결정 필요.
//   지시   최고관리자가 특정 사이트AI 에게 일감을 준다. 지시는 순번을 앞선다.
//
// 바꾸지 않는 것 — 지시는 권한을 넓히지 않는다. 최고관리자의 지시는 '무엇을 할지' 를
// 정하는 일감이고, '관문을 건너뛰어도 된다' 는 허가가 아니다. 모든 행위는 여전히
// resolveSiteAiAuthority 와 covenantActionConstraint 를 지난다. 이 모듈은 실행을
// 허가하지 않는다.

import { normalizeTenantAdminRole } from './tenant-admin-policy.js';
import { SITE_AI_SCOPE, DISCRETION_PROFILES, resolveSiteAiAuthority } from './ekodi-site-ai-authority.js';
import { covenantActionConstraint } from './ekodi-covenant-objectives.js';

export const SITE_AI_ROSTER_CONTRACT = 'ekodi.site-ai.roster.v1';

// 최고관리자는 이름이 아니라 역할로 적는다. 소유자는 두 명이라고 말했고, 사람은
// 바뀔 수 있다. 이름을 박으면 한 사람이 빠질 때 보고가 조용히 끊긴다.
//
// 역할 문자열은 한 개가 아니다. 같은 두 사람이 두 세계에서 다른 이름으로 불린다 —
// EKODI 세션(auth-worker /api/session)은 'super_admin', Supabase 프로필
// (profiles.platform_admin)은 'platform_admin'. 하나만 받으면 다른 쪽 문으로 들어온
// 진짜 최고관리자가 거부된다. 그래서 집합으로 받는다.
// 이 집합은 church-member-portal.js 의 PLATFORM_ONLY_ROLES 와 같아야 하며,
// test/ekodi-site-ai-roster.test.mjs 가 그 일치를 고정한다(한쪽만 바뀌면 CI 가 깨진다).
export const SUPER_ADMIN_ROLES = Object.freeze(['super_admin', 'platform_admin']);
// 보고서에 적는 이름표. 관문이 아니라 표시용이다.
export const SUPER_ADMIN_ROLE = 'platform_admin';
export const SUPER_ADMIN_EXPECTED_COUNT = 2;

/**
 * 이 역할이 최고관리자인가. 관문은 전부 이 함수 하나만 쓴다.
 * 정규화는 손으로 쓰지 않고 플랫폼의 normalizeTenantAdminRole 을 그대로 쓴다 —
 * church-member-portal 이 PLATFORM_ONLY_ROLES 를 검사할 때 쓰는 바로 그 함수다.
 * 같은 역할 문자열을 두 곳에서 다르게 정규화하면, 어긋나는 쪽에서 거부되는 사람은
 * 진짜 최고관리자다.
 */
export function isSuperAdminRole(role) {
  return SUPER_ADMIN_ROLES.includes(normalizeTenantAdminRole(role));
}

// 등록부의 ownerKind 로부터 재량 묶음을 '유도' 한다. 유도이지 단언이 아니므로
// derived 로 표시하고, 모르는 종류는 가장 좁은 묶음(금전)으로 닫는다.
const PROFILE_BY_OWNER_KIND = Object.freeze({
  church: 'content',
  organization: 'community',
  region: 'community',
  store: 'money',
  business: 'money',
});

// 소유자가 확인한 재량 묶음 (2026-12-12).
//
// 아래 9곳은 ownerKind 로부터 '유도' 되어 있었고, 유도는 단언이 아니므로
// profileNeedsOwnerDecision: true 로 표시되어 보고마다 결정 요청으로 올라갔다.
// 소유자가 유도값을 그대로 확인했으므로 여기에 명시한다 — 확인된 뒤에는 더 이상
// 결정 요청으로 올리지 않는다. 같은 질문을 계속 올리면 진짜 결정이 필요한 항목이
// 묻힌다.
//
// 코드에 적는 이유: 표가 아니라 선언이어야 검토되고, 검토된 것만 권한이 된다.
// 묶음을 바꾸려면 이 줄을 고치고 PR 을 열어야 한다 — 조용히 바뀌지 않는다.
export const OWNER_CONFIRMED_PROFILES = Object.freeze({
  // 고객 매장 — 금전
  bbqcg: 'money',
  pizzamaru: 'money',
  yogurt: 'money',
  // 에코디 사업체 — 금전
  'ekodi-trade': 'money',
  'ekodi-cafe': 'money',
  gongbang: 'money',
  // 단체 — 사람 모임
  cgma: 'community',
  mnubiz: 'community',
  'ekodi-lab': 'community',
});

// 권한층(언약 기둥이 걸린 에코디 서비스)과 개선 등록부(고객·조직 사이트)를 잇는
// 명시적 다리. 추측으로 잇지 않는다 — 여기 없는 사이트는 유도값으로 닫는다.
export const SCOPE_BRIDGE = Object.freeze({
  'ekodi-church': 'church',
  'ekodi-biz': 'biz',
  'local-cheonggye': 'local-commerce',
  ekodimission: 'mission',
});

const MODULE_AI_BY_PROFILE = Object.freeze({
  content: Object.freeze(['ministry', 'community']),
  community: Object.freeze(['community', 'marketing']),
  money: Object.freeze(['commerce', 'finance', 'marketing']),
});

const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);

/** 사이트 하나에 AI 하나. 이름과 재량과 협업 상대를 함께 갖는다. */
function siteAiRecord(site) {
  const siteId = clean(site?.id, 120);
  if (!siteId) return null;
  const bridged = SCOPE_BRIDGE[siteId] || null;
  const scoped = bridged ? SITE_AI_SCOPE[bridged] : null;
  const ownerKind = clean(site?.ownerKind, 80);
  const confirmed = OWNER_CONFIRMED_PROFILES[siteId] || null;
  // 순서가 뜻을 갖는다. 언약 다리(권한층) → 소유자 확인 → ownerKind 유도 → 가장 좁게.
  // 소유자 확인이 언약 다리를 덮지 못하게 두 번째에 둔다 — 언약 기둥이 걸린
  // 사이트의 묶음은 권한층이 정하고, 그것은 소유자 확인으로 바꾸는 것이 아니다.
  const profile = scoped?.profile || confirmed || PROFILE_BY_OWNER_KIND[ownerKind] || 'money';
  const known = !!DISCRETION_PROFILES[profile];
  return Object.freeze({
    contract: SITE_AI_ROSTER_CONTRACT,
    aiId: 'site-ai:' + siteId,
    siteId,
    name: clean(site?.name, 180) || siteId,
    canonicalUrl: clean(site?.canonicalUrl, 500),
    ownerKind,
    // 권한층의 사이트 열쇠. 다리가 없으면 null — 언약 바닥 판정이 붙지 않는다는 뜻이다.
    scopeKey: bridged,
    profile: known ? profile : 'money',
    profileKo: (DISCRETION_PROFILES[known ? profile : 'money'] || {}).ko || '금전',
    // 유도인지 단언인지 밝힌다. 유도된 것은 소유자 확인이 필요하다.
    profileSource: scoped ? 'authority_scope' : (confirmed ? 'owner_confirmed' : 'derived_from_owner_kind'),
    // 확인된 것은 더 이상 결정 요청으로 올리지 않는다.
    profileNeedsOwnerDecision: !scoped && !confirmed,
    collaboratesWith: scoped?.collaboratesWith || MODULE_AI_BY_PROFILE[known ? profile : 'money'],
    reportsTo: SUPER_ADMIN_ROLE,
    executionAuthorized: false,
  });
}

/** 개선 대상 사이트마다 AI 를 세운다. 등록부가 유일한 출처다. */
export function buildSiteAiRoster(targets = []) {
  const list = (Array.isArray(targets) ? targets : [])
    .map(siteAiRecord)
    .filter(Boolean);
  const seen = new Set();
  const unique = list.filter(record => (seen.has(record.aiId) ? false : seen.add(record.aiId)));
  return Object.freeze(unique);
}

/**
 * 사이트AI 하나가 최고관리자에게 올리는 보고. 네 가지를 항상 갖는다 —
 * 본 것, 한 것, 제안, 결정 필요. 비어 있어도 자리는 남긴다. 자리가 없으면
 * '결정 필요' 가 조용히 사라진다.
 */
export function siteAiReport({ ai, observed = [], acted = [], proposed = [], decisionNeeded = [], scorecard = null } = {}) {
  if (!ai || typeof ai !== 'object' || ai.contract !== SITE_AI_ROSTER_CONTRACT) {
    return Object.freeze({ contract: SITE_AI_ROSTER_CONTRACT, ok: false, reason: 'unknown_site_ai' });
  }
  const list = (value, max = 20) => Object.freeze((Array.isArray(value) ? value : []).map(v => clean(v, 500)).filter(Boolean).slice(0, max));
  const covenant = ai.scopeKey
    ? covenantActionConstraint({ action: { site: ai.scopeKey }, scorecard })
    : Object.freeze({ highImpact: false, reason: 'covenant_not_bound', criteria: [] });

  const needs = [...list(decisionNeeded)];
  // 바닥이 깨졌거나 재지 못했으면 그것이 첫 줄이다. 확장 제안보다 앞선다.
  if (covenant.highImpact === true) needs.unshift('언약 바닥: ' + covenant.reason);
  // 재량 묶음이 유도된 사이트는 소유자가 한 번 정해 주어야 한다.
  if (ai.profileNeedsOwnerDecision === true) needs.push('재량 묶음 확정 필요(현재 ' + ai.profileKo + ', 소유자 종류에서 유도)');

  return Object.freeze({
    contract: SITE_AI_ROSTER_CONTRACT,
    ok: true,
    aiId: ai.aiId,
    siteId: ai.siteId,
    name: ai.name,
    canonicalUrl: ai.canonicalUrl,
    reportsTo: SUPER_ADMIN_ROLE,
    observed: list(observed),
    acted: list(acted),
    // 바닥이 깨진 사이트의 제안은 확장이 아니라 복구다.
    proposed: covenant.highImpact === true ? Object.freeze([]) : list(proposed),
    proposalsWithheld: covenant.highImpact === true,
    decisionNeeded: Object.freeze(needs.slice(0, 20)),
    covenantReason: covenant.reason,
    executionAuthorized: false,
  });
}

/**
 * 최고관리자의 지시를 받는다. 지시는 '무엇을 할지' 를 정하는 일감이고,
 * 관문을 건너뛰는 허가가 아니다 — 그래서 받은 뒤에도 재량 판정을 그대로 지난다.
 */
export function acceptSuperAdminDirective({ directive, roster = [], scorecard = null } = {}) {
  const refuse = reason => Object.freeze({ contract: SITE_AI_ROSTER_CONTRACT, accepted: false, reason });
  if (!directive || typeof directive !== 'object') return refuse('directive_missing');
  if (!isSuperAdminRole(directive.issuerRole)) return refuse('issuer_not_super_admin');

  const aiId = clean(directive.aiId, 160);
  const ai = (Array.isArray(roster) ? roster : []).find(r => r?.aiId === aiId);
  if (!ai) return refuse('unknown_site_ai');

  const action = clean(directive.action, 60);
  const instruction = clean(directive.instruction, 2000);
  if (!instruction) return refuse('instruction_empty');

  // 받은 지시도 재량 판정을 지난다. 최고관리자가 '하라' 고 해서 사이트AI 가
  // 혼자 할 수 있게 되는 것은 아니다 — 누가 승인해야 하는지가 여기서 정해진다.
  const authority = resolveSiteAiAuthority({
    siteId: ai.scopeKey || undefined,
    action,
    scorecard,
    crossSite: directive.crossSite === true,
    material: directive.material === true,
  });

  return Object.freeze({
    contract: SITE_AI_ROSTER_CONTRACT,
    accepted: true,
    aiId: ai.aiId,
    siteId: ai.siteId,
    action: action || null,
    instruction,
    // 지시는 순번을 앞선다. 그러나 권한을 넓히지는 않는다.
    outranksRotation: true,
    requiredApproval: authority.level,
    authorityReason: authority.reason,
    covenantReason: authority.covenantReason,
    executionAuthorized: false,
    finalHumanGateDeterminedByOrchestrator: true,
  });
}

/**
 * 사이트AI 의 기억 한 줄. 증거가 없으면 쌓지 않는다 — 증거 없는 노하우는
 * 다음 판단을 흐리게 만든다.
 */
export function fileSiteAiMemory({ ai, lesson, evidence } = {}) {
  if (!ai || typeof ai !== 'object' || ai.contract !== SITE_AI_ROSTER_CONTRACT) {
    return Object.freeze({ contract: SITE_AI_ROSTER_CONTRACT, filed: false, reason: 'unknown_site_ai' });
  }
  const text = clean(lesson, 1000);
  if (!text) return Object.freeze({ contract: SITE_AI_ROSTER_CONTRACT, filed: false, reason: 'lesson_empty' });
  const kinds = new Set(['improvement_run', 'production_verification', 'owner_decision', 'incident']);
  const kind = clean(evidence?.kind, 60);
  const ref = clean(evidence?.ref, 200);
  if (!kinds.has(kind) || !ref) {
    return Object.freeze({ contract: SITE_AI_ROSTER_CONTRACT, filed: false, reason: 'evidence_required' });
  }
  return Object.freeze({
    contract: SITE_AI_ROSTER_CONTRACT,
    filed: true,
    aiId: ai.aiId,
    siteId: ai.siteId,
    lesson: text,
    evidence: Object.freeze({ kind, ref }),
  });
}

/**
 * 다음에 누가 일할지. 지시가 있으면 지시가, 없으면 순번이 정한다.
 * 순번은 기존 싱글톤 커서와 같은 방식을 쓴다 — 바꾸지 않고 읽는다.
 */
export function nextSiteAiTurn({ roster = [], directives = [], cursorIndex = 0 } = {}) {
  const list = Array.isArray(roster) ? roster.filter(r => r?.aiId) : [];
  if (list.length === 0) return Object.freeze({ contract: SITE_AI_ROSTER_CONTRACT, chosen: null, reason: 'roster_empty' });

  const pending = (Array.isArray(directives) ? directives : []).filter(d => d?.accepted === true && list.some(r => r.aiId === d.aiId));
  if (pending.length > 0) {
    const directive = pending[0];
    return Object.freeze({
      contract: SITE_AI_ROSTER_CONTRACT,
      chosen: directive.aiId,
      reason: 'super_admin_directive',
      instruction: directive.instruction || '',
      requiredApproval: directive.requiredApproval || null,
    });
  }
  const index = Number.isInteger(cursorIndex) && cursorIndex >= 0 ? cursorIndex % list.length : 0;
  return Object.freeze({
    contract: SITE_AI_ROSTER_CONTRACT,
    chosen: list[index].aiId,
    reason: 'rotation',
    cursorIndex: index,
  });
}

/** 최고관리자가 한 장으로 보는 명부. 사람이 읽을 수 있어야 위임이다. */
export function describeSiteAiRoster(roster = []) {
  const list = Array.isArray(roster) ? roster : [];
  return Object.freeze({
    contract: SITE_AI_ROSTER_CONTRACT,
    count: list.length,
    reportsTo: SUPER_ADMIN_ROLE,
    expectedSuperAdmins: SUPER_ADMIN_EXPECTED_COUNT,
    needingOwnerDecision: Object.freeze(list.filter(r => r.profileNeedsOwnerDecision).map(r => r.siteId)),
    covenantBound: Object.freeze(list.filter(r => r.scopeKey).map(r => r.siteId)),
    rows: Object.freeze(list.map(r => Object.freeze({
      aiId: r.aiId, siteId: r.siteId, name: r.name, url: r.canonicalUrl,
      profileKo: r.profileKo, profileSource: r.profileSource,
      collaboratesWith: r.collaboratesWith, scopeKey: r.scopeKey,
    }))),
  });
}
