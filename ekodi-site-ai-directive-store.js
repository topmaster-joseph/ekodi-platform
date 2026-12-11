// 최고관리자 → 사이트별AI 지시의 발행·수령·완료 (EKODI-SITE-AI-DIRECTIVE-001)
//
// 2026-12-11. site_ai_report 로 '보고' 가 흐르기 시작했다. 그러나 보고만 있고 지시가
// 없으면 사이트AI 는 말을 거는 기록 장치일 뿐이다. 소유자가 요청한 것은 양방향이다 —
// "최고관리자 2명에게 보고하거나 지시를 받을 수 있어야 되니까."
//
// 이 모듈이 지키는 것, 그리고 왜
//
//   권한을 넓히지 않는다
//     지시는 순번을 앞선다. 그러나 권한은 넓히지 않는다. 그래서 이 모듈은 '무엇을
//     하라' 는 말을 직접 받지 않는다 — 명부의 acceptSuperAdminDirective() 가 이미
//     재량 판정을 지난 '결정' 만 받는다. 거부된 지시는 적을 길이 없고, 승인 등급
//     (required_approval)은 발행 시점에 확정되어 뒤에서 바꿀 수 없다.
//     이 모듈에 등급을 고치는 함수는 없다. 있을 수 있는 문은 열릴 수 있다.
//
//   실행을 허가하지 않는다
//     집어들었다(claimed)는 것은 '내가 맡는다' 일 뿐 '해도 된다' 가 아니다.
//     표에 execution_authorized 열이 없고, 이 모듈이 돌려주는 모든 값에
//     executionAuthorized: false 가 붙는다.
//
//   남의 일감을 집어들 수 없다
//     claim·complete 는 aiId 가 맞아야 통한다. 사이트AI 하나가 다른 사이트의
//     지시를 처리하면, 그 사이트의 재량 범위를 우회하는 길이 된다.
//
//   읽을 수 없는 것과 없는 것을 구분한다
//     표가 없거나 저장소를 못 읽을 때 '지시 없음' 이 아니라 available:false 를
//     돌려준다. 최고관리자가 조용한 고장을 '평온' 으로 읽으면 안 된다.

import { SITE_AI_ROSTER_CONTRACT, isSuperAdminRole } from './ekodi-site-ai-roster.js';

export const SITE_AI_DIRECTIVE_CONTRACT = 'ekodi.site-ai.directive.v1';

/** 이 등급의 지시는 일감으로 쌓지 않는다 — 아무도 할 수 없는 일감은 줄만 늘린다. */
const UNWORKABLE_APPROVAL = 'refused';

const store = (env = {}) => (env?.DB?.prepare ? env.DB : null);
const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const nowIso = () => new Date().toISOString();
const changed = result => Number(result?.meta?.changes ?? result?.changes ?? 0) > 0;

/**
 * 지시를 발행한다. 받는 것은 사람의 말이 아니라 명부의 '결정' 이다.
 * decision = acceptSuperAdminDirective({ directive, roster, scorecard })
 */
export async function issueSiteAiDirective(env = {}, { decision, issuerRole, issuerName, id = null } = {}) {
  const outcome = reason => Object.freeze({ contract: SITE_AI_DIRECTIVE_CONTRACT, issued: false, reason });

  // 명부가 통과시킨 결정만 받는다. 사람의 말을 직접 받으면 재량 판정을 건너뛰는
  // 두 번째 길이 생긴다.
  if (!decision || typeof decision !== 'object'
    || decision.contract !== SITE_AI_ROSTER_CONTRACT || decision.accepted !== true) {
    return outcome('decision_invalid');
  }
  // 결정이 실행 허가를 들고 오는 일은 없어야 한다. 들고 왔다면 그것은 명부가 아니라
  // 위조된 모양이므로 적지 않는다.
  if (decision.executionAuthorized !== false) return outcome('decision_claims_execution');
  if (!isSuperAdminRole(issuerRole)) return outcome('issuer_not_super_admin');

  const approval = clean(decision.requiredApproval, 40);
  if (!approval) return outcome('required_approval_missing');
  if (approval === UNWORKABLE_APPROVAL) {
    return Object.freeze({
      contract: SITE_AI_DIRECTIVE_CONTRACT, issued: false, reason: 'action_refused_by_authority',
      authorityReason: clean(decision.authorityReason, 160) || null,
      covenantReason: clean(decision.covenantReason, 160) || null,
    });
  }

  const name = clean(issuerName, 180);
  if (!name) return outcome('issuer_name_required');

  const db = store(env);
  if (!db) return outcome('directive_store_unavailable');

  const directiveId = clean(id, 160) || ('site-ai-directive:' + decision.aiId + ':' + Date.now());
  try {
    const result = await db.prepare(
      'INSERT INTO site_ai_directive (id,ai_id,site_id,issuer_role,issuer_name,action,instruction,required_approval,authority_reason,covenant_reason,cross_site,material,created_at) ' +
      'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING'
    ).bind(
      directiveId, decision.aiId, decision.siteId,
      clean(issuerRole, 80).toLowerCase(), name,
      clean(decision.action, 60) || null,
      clean(decision.instruction, 2000),
      approval,
      clean(decision.authorityReason, 160) || null,
      clean(decision.covenantReason, 160) || null,
      decision.crossSite === true ? 1 : 0,
      decision.material === true ? 1 : 0,
      nowIso(),
    ).run();
    return Object.freeze({
      contract: SITE_AI_DIRECTIVE_CONTRACT,
      issued: changed(result),
      reason: changed(result) ? 'issued' : 'duplicate_directive',
      id: directiveId,
      aiId: decision.aiId,
      siteId: decision.siteId,
      requiredApproval: approval,
      // 적혔다는 것이 해도 된다는 뜻이 아니다.
      executionAuthorized: false,
    });
  } catch (error) {
    return Object.freeze({
      contract: SITE_AI_DIRECTIVE_CONTRACT, issued: false, reason: 'directive_write_failed',
      detail: clean(error?.message || error, 200),
    });
  }
}

function presentDirective(row = {}) {
  return Object.freeze({
    id: clean(row.id, 160),
    aiId: clean(row.ai_id, 160),
    siteId: clean(row.site_id, 120),
    issuerRole: clean(row.issuer_role, 80),
    issuerName: clean(row.issuer_name, 180),
    action: clean(row.action, 60) || null,
    instruction: clean(row.instruction, 2000),
    requiredApproval: clean(row.required_approval, 40),
    authorityReason: clean(row.authority_reason, 160) || null,
    covenantReason: clean(row.covenant_reason, 160) || null,
    crossSite: Number(row.cross_site) === 1,
    material: Number(row.material) === 1,
    createdAt: clean(row.created_at, 40),
    claimedAt: clean(row.claimed_at, 40) || null,
    completedAt: clean(row.completed_at, 40) || null,
    completionNote: clean(row.completion_note, 1000) || null,
    cancelledAt: clean(row.cancelled_at, 40) || null,
    cancelledBy: clean(row.cancelled_by, 180) || null,
    // 읽어서 보여주는 것도 허가가 아니다.
    executionAuthorized: false,
  });
}

/** 이 사이트AI 에게 열려 있는 일감. 끝났거나 취소된 것은 빼고 오래된 것부터. */
export async function openSiteAiDirectives(env = {}, { aiId, limit = 10 } = {}) {
  const unavailable = reason => Object.freeze({
    contract: SITE_AI_DIRECTIVE_CONTRACT, available: false, reason, directives: Object.freeze([]),
  });
  const id = clean(aiId, 160);
  if (!id) return unavailable('ai_id_required');
  const db = store(env);
  if (!db) return unavailable('directive_store_unavailable');
  const take = Math.min(Math.max(Number.isFinite(Number(limit)) ? Math.trunc(Number(limit)) : 10, 1), 50);
  try {
    const result = await db.prepare(
      'SELECT * FROM site_ai_directive WHERE ai_id=? AND completed_at IS NULL AND cancelled_at IS NULL ' +
      'ORDER BY created_at ASC LIMIT ?'
    ).bind(id, take).all();
    const rows = Array.isArray(result?.results) ? result.results : [];
    return Object.freeze({
      contract: SITE_AI_DIRECTIVE_CONTRACT, available: true, aiId: id,
      directives: Object.freeze(rows.map(presentDirective)),
    });
  } catch (error) {
    return unavailable('directive_read_failed');
  }
}

/** 최고관리자 화면용. 전체 또는 아직 끝나지 않은 지시를 최근 것부터. */
export async function readSiteAiDirectives(env = {}, { limit = 50, pendingOnly = false } = {}) {
  const unavailable = reason => Object.freeze({
    contract: SITE_AI_DIRECTIVE_CONTRACT, available: false, reason, directives: Object.freeze([]),
  });
  const db = store(env);
  if (!db) return unavailable('directive_store_unavailable');
  const take = Math.min(Math.max(Number.isFinite(Number(limit)) ? Math.trunc(Number(limit)) : 50, 1), 200);
  const where = pendingOnly === true ? ' WHERE completed_at IS NULL AND cancelled_at IS NULL' : '';
  try {
    const result = await db.prepare(
      'SELECT * FROM site_ai_directive' + where + ' ORDER BY created_at DESC LIMIT ?'
    ).bind(take).all();
    const rows = Array.isArray(result?.results) ? result.results : [];
    const directives = rows.map(presentDirective);
    return Object.freeze({
      contract: SITE_AI_DIRECTIVE_CONTRACT, available: true,
      directives: Object.freeze(directives),
      openCount: directives.filter(d => !d.completedAt && !d.cancelledAt).length,
      ownerApprovalCount: directives.filter(d => d.requiredApproval === 'owner' && !d.completedAt && !d.cancelledAt).length,
    });
  } catch (error) {
    return unavailable('directive_read_failed');
  }
}

/** 사이트AI 가 자기 일감을 집어든다. 집어든다는 것은 실행 허가가 아니다. */
export async function claimSiteAiDirective(env = {}, { id, aiId } = {}) {
  const outcome = reason => Object.freeze({ contract: SITE_AI_DIRECTIVE_CONTRACT, claimed: false, reason });
  const directiveId = clean(id, 160);
  const owner = clean(aiId, 160);
  if (!directiveId || !owner) return outcome('claim_target_required');
  const db = store(env);
  if (!db) return outcome('directive_store_unavailable');
  try {
    // ai_id=? 가 관문이다. 남의 사이트 일감을 집어들면 그 사이트의 재량 범위를
    // 우회하는 길이 된다. claimed_at IS NULL 은 두 번 집어들지 않게 한다.
    const result = await db.prepare(
      'UPDATE site_ai_directive SET claimed_at=? WHERE id=? AND ai_id=? ' +
      'AND claimed_at IS NULL AND completed_at IS NULL AND cancelled_at IS NULL'
    ).bind(nowIso(), directiveId, owner).run();
    return Object.freeze({
      contract: SITE_AI_DIRECTIVE_CONTRACT,
      claimed: changed(result),
      reason: changed(result) ? 'claimed' : 'not_claimable',
      id: directiveId, aiId: owner,
      executionAuthorized: false,
    });
  } catch (error) {
    return outcome('directive_write_failed');
  }
}

/** 사이트AI 가 자기 일감을 끝냈다고 적는다. 무엇을 했는지 없으면 적지 않는다. */
export async function completeSiteAiDirective(env = {}, { id, aiId, note } = {}) {
  const outcome = reason => Object.freeze({ contract: SITE_AI_DIRECTIVE_CONTRACT, completed: false, reason });
  const directiveId = clean(id, 160);
  const owner = clean(aiId, 160);
  if (!directiveId || !owner) return outcome('complete_target_required');
  // 무엇을 했는지 없는 '완료' 는 완료가 아니다. 최고관리자가 확인할 수 없다.
  const detail = clean(note, 1000);
  if (!detail) return outcome('completion_note_required');
  const db = store(env);
  if (!db) return outcome('directive_store_unavailable');
  try {
    const result = await db.prepare(
      'UPDATE site_ai_directive SET completed_at=?, completion_note=? WHERE id=? AND ai_id=? ' +
      'AND completed_at IS NULL AND cancelled_at IS NULL'
    ).bind(nowIso(), detail, directiveId, owner).run();
    return Object.freeze({
      contract: SITE_AI_DIRECTIVE_CONTRACT,
      completed: changed(result),
      reason: changed(result) ? 'completed' : 'not_completable',
      id: directiveId, aiId: owner,
    });
  } catch (error) {
    return outcome('directive_write_failed');
  }
}

/** 최고관리자가 지시를 거둔다. 행을 지우지 않는다 — 왜 그 일을 했는지가 남아야 한다. */
export async function cancelSiteAiDirective(env = {}, { id, actorRole, actorName } = {}) {
  const outcome = reason => Object.freeze({ contract: SITE_AI_DIRECTIVE_CONTRACT, cancelled: false, reason });
  const directiveId = clean(id, 160);
  if (!directiveId) return outcome('cancel_target_required');
  if (!isSuperAdminRole(actorRole)) return outcome('actor_not_super_admin');
  const name = clean(actorName, 180);
  if (!name) return outcome('actor_name_required');
  const db = store(env);
  if (!db) return outcome('directive_store_unavailable');
  try {
    const result = await db.prepare(
      'UPDATE site_ai_directive SET cancelled_at=?, cancelled_by=? WHERE id=? AND completed_at IS NULL AND cancelled_at IS NULL'
    ).bind(nowIso(), name, directiveId).run();
    return Object.freeze({
      contract: SITE_AI_DIRECTIVE_CONTRACT,
      cancelled: changed(result),
      reason: changed(result) ? 'cancelled' : 'not_cancellable',
      id: directiveId,
    });
  } catch (error) {
    return outcome('directive_write_failed');
  }
}
