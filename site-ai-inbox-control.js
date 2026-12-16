// 최고관리자 2명의 사이트AI 수신함 API (EKODI-SITE-AI-DIRECTIVE-001)
//
// 소유자 지시 2026-12-11: "사이트별AI는 ... 최고관리자 2명에게 보고하거나 지시를
// 받을 수 있어야 되니까."
//
// 이 모듈은 그 두 방향을 사람이 쓸 수 있는 한 곳으로 모은다.
//   읽기  — 각 사이트AI 의 보고, 아직 끝나지 않은 지시, 결정이 필요한 항목
//   쓰기  — 보고 읽음 표시, 지시 발행, 지시 거두기
//
// 지키는 것
//
//   권한은 역할에서 온다
//     EKODI 세션은 역할을 'super_admin' 으로, Supabase 프로필은 'platform_admin'
//     으로 부른다. 같은 두 사람이다. 그래서 문자열을 박지 않고 isSuperAdminRole()
//     로 묻는다 — 한쪽만 받으면 다른 문으로 들어온 최고관리자가 거부된다.
//
//   이 API 는 실행하지 않는다
//     지시를 '적는' 곳이고 '하는' 곳이 아니다. 발행된 지시도 승인 등급을 그대로
//     지니며, 응답에 executionAuthorized: false 가 붙는다.
//
//   행위 어휘를 내보낸다
//     없는 행위 이름(예: 'content_copy_edit')은 닫힌 쪽(owner)으로 떨어진다.
//     화면이 어휘를 추측하면 "AI 가 아무것도 자율로 못 한다" 는 증상이 생기므로,
//     각 사이트AI 의 재량 묶음을 응답에 함께 실어 보낸다.

import authWorker from './auth-worker.js';
import { isSuperAdminRole, buildSiteAiRoster, acceptSuperAdminDirective, describeSiteAiRoster } from './ekodi-site-ai-roster.js';
import { eligibleSiteImprovementTargets } from './ekodi-site-improvement-scheduler.js';
import { readSiteAiReports, acknowledgeSiteAiReport } from './ekodi-site-ai-report-store.js';
import {
  readSiteAiDirectives, issueSiteAiDirective, cancelSiteAiDirective,
} from './ekodi-site-ai-directive-store.js';
import { DISCRETION_PROFILES } from './ekodi-site-ai-authority.js';
import { readImprovementLoopHealth } from './ekodi-site-improvement-health.js';

export const SITE_AI_INBOX_PATH = '/api/control/site-ai-inbox';

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  },
});

const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);

/** 세션을 가져온다. 시험이 진짜 관문을 지날 수 있도록 이 한 걸음만 갈아낀다. */
async function fetchSession(request, env) {
  const url = new URL(request.url);
  url.pathname = '/api/session';
  url.search = '';
  return authWorker.fetch(new Request(url.toString(), { method: 'GET', headers: request.headers }), env);
}

/**
 * 세션에서 최고관리자 신분을 확인한다. 역할 문자열을 박지 않는다.
 *
 * 이 함수가 실제 관문이다. 시험이 resolveActor 를 주입해 버리면 바로 이 관문이
 * 시험되지 않고 지나간다 — 변이 시험이 그 빈틈을 드러냈으므로 내보내서 직접 건다.
 */
export async function superAdminActor(request, env, { getSession = fetchSession } = {}) {
  const response = await getSession(request, env);
  if (!response.ok) return null;
  const session = await response.json().catch(() => null);
  // === true 로 엄격하게 본다. 2026-12-12 측정: 이 저장소의 세션 생산자는 모두
  // 진짜 boolean(true/false/Boolean(..)/!!session)을 내려주므로, 엄격하게 봐도
  // 진짜 세션이 막히지 않고 'yes' 같은 잡값만 걸러진다.
  if (session?.authenticated !== true) return null;
  if (!isSuperAdminRole(session.role)) return null;
  // 감사 기록의 주체. 이름이 없으면 역할로 적되, 비워 두지 않는다 —
  // 누가 결정했는지 없는 기록은 위임의 근거가 되지 못한다.
  //
  // 먼저 다듬고 나서 대체한다. '   ' 는 truthy 라서 (email || role) 로 쓰면
  // 공백이 역할을 이기고, 다듬은 뒤에는 빈 이름이 남는다.
  const role = clean(session.role, 80);
  const email = clean(session.email, 180);
  return Object.freeze({ role, name: email || role });
}

function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try { return origin === new URL(request.url).origin; } catch { return false; }
}

/**
 * 각 사이트AI 가 실제로 쓸 수 있는 행위 어휘. 화면이 추측하지 않게 함께 보낸다.
 *
 * 어휘는 scopeKey 가 아니라 profile 에서 끌어온다. 12개 중 9개는 언약 사이트로
 * 이어지지 않아 scopeKey 가 null 이지만 profile(money 등)은 유도되어 있다.
 * scopeKey 로 찾으면 그 9개의 어휘가 비고, 화면은 보낼 행위를 하나도 못 보여준다.
 */
function actionVocabulary(roster = []) {
  const out = {};
  for (const ai of roster) {
    const profile = DISCRETION_PROFILES[ai.profile] || null;
    out[ai.aiId] = profile
      ? Object.freeze({
        profile: ai.profile,
        ko: profile.ko,
        autonomous: [...profile.autonomous],
        orchestrator: [...profile.orchestrator],
        owner: [...profile.owner],
        refused: [...profile.refused],
      })
      // 재량 묶음을 모르면 어휘를 꾸며내지 않는다. 화면은 '확인필요' 로 보여준다.
      : null;
  }
  return out;
}

export async function handleSiteAiInboxControl(request, env, { resolveActor = superAdminActor } = {}) {
  if (new URL(request.url).pathname !== SITE_AI_INBOX_PATH) return null;
  if (!['GET', 'POST'].includes(request.method)) return json({ ok: false, code: 'METHOD_NOT_ALLOWED' }, 405);
  if (!sameOrigin(request)) return json({ ok: false, code: 'ORIGIN_FORBIDDEN' }, 403);

  const actor = await resolveActor(request, env);
  if (!actor) return json({ ok: false, code: 'SUPER_ADMIN_ONLY' }, 403);

  let roster = [];
  try { roster = buildSiteAiRoster(eligibleSiteImprovementTargets()); } catch { roster = []; }

  if (request.method === 'GET') {
    const [reports, directives, improvementLoop] = await Promise.all([
      readSiteAiReports(env, { limit: 60 }),
      readSiteAiDirectives(env, { limit: 60 }),
      // 보고·지시가 아무리 잘 흘러도, 그 아래 개선 고리가 멈춰 있으면 아무 일도
      // 일어나지 않는다. 그 사실이 같은 화면에 보여야 한다.
      readImprovementLoopHealth(env),
    ]);
    return json({
      ok: true,
      actor: { role: actor.role, name: actor.name },
      roster: roster.map(ai => ({
        aiId: ai.aiId, siteId: ai.siteId, name: ai.name, canonicalUrl: ai.canonicalUrl,
        scopeKey: ai.scopeKey || null,
        profile: ai.profile || null, profileKo: ai.profileKo || null,
        profileSource: ai.profileSource || null,
        profileNeedsOwnerDecision: ai.profileNeedsOwnerDecision === true,
        collaboratesWith: Array.isArray(ai.collaboratesWith) ? [...ai.collaboratesWith] : [],
      })),
      actions: actionVocabulary(roster),
      summary: (() => { try { return describeSiteAiRoster(roster); } catch { return null; } })(),
      reports,
      directives,
      improvementLoop,
      // 읽는 것도, 적는 것도 실행 허가가 아니다.
      executionAuthorized: false,
    });
  }

  const body = await request.json().catch(() => ({}));
  const action = clean(body?.action, 60);

  if (action === 'acknowledge_report') {
    const result = await acknowledgeSiteAiReport(env, {
      id: body?.id, actorRole: actor.role, actorName: actor.name,
    });
    return json({ ok: result?.acknowledged === true, result }, result?.acknowledged === true ? 200 : 409);
  }

  if (action === 'issue_directive') {
    // 사람의 말은 먼저 명부의 재량 판정을 지난다. 이 API 가 판정을 흉내내면
    // 두 곳의 규칙이 어긋나고, 어긋나는 쪽이 느슨하면 그것이 통로가 된다.
    const decision = acceptSuperAdminDirective({
      directive: {
        issuerRole: actor.role,
        aiId: body?.aiId,
        action: body?.directiveAction,
        instruction: body?.instruction,
        crossSite: body?.crossSite === true,
        material: body?.material === true,
      },
      roster,
      // 언약 바닥 수집기가 아직 없다. null 이면 바닥은 닫힌 쪽으로 남는다 — 확인필요.
      scorecard: null,
    });
    if (decision?.accepted !== true) {
      return json({ ok: false, code: 'DIRECTIVE_REFUSED', reason: decision?.reason || 'unknown', decision }, 409);
    }
    const result = await issueSiteAiDirective(env, {
      decision, issuerRole: actor.role, issuerName: actor.name,
    });
    return json({
      ok: result?.issued === true,
      result,
      requiredApproval: decision.requiredApproval,
      authorityReason: decision.authorityReason || null,
      // 적혔다는 것이 해도 된다는 뜻이 아니다.
      executionAuthorized: false,
    }, result?.issued === true ? 200 : 409);
  }

  if (action === 'cancel_directive') {
    const result = await cancelSiteAiDirective(env, {
      id: body?.id, actorRole: actor.role, actorName: actor.name,
    });
    return json({ ok: result?.cancelled === true, result }, result?.cancelled === true ? 200 : 409);
  }

  return json({ ok: false, code: 'UNKNOWN_ACTION' }, 400);
}
