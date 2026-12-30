// AI 작업이력 (SITE-AI-WORK-HISTORY-001, 2026-12-31 소유자 지시)
//
// "자율점검과 자율개선 모두 사이트별AI가 일차적으로 진행하게 하고 추가적으로 필요하면 중앙AI랑 협업하고
//  필요하면 최고관리자인 나에게 보고 및 허락을 받도록 해. 사이트별 사이트관리 메뉴에 AI작업이력 탭버튼을
//  추가해서 이력을 보여줘. 이것을 최고관리자 화면에서 그대로 가져와서 볼 수 있게 하고."
//
//  1. 자체점검 결과 접수: GitHub Actions OIDC 로 서명된 점검 작업만 보낼 수 있다(비밀값 없음, 구조 정보만).
//  2. 단계 판정: 사이트 AI → 중앙 AI → 최고관리자. 재량은 기존 등록부(DISCRETION_PROFILES)를 그대로 따른다.
//  3. 이력 조회: 같은 사이트 관리자와 최고관리자만. 화면은 한 곳(/site-ai-history)이고 두 메뉴가 같은 주소를 연다.
// 이 모듈은 병합·배포를 허가하지 않는다. 등록한 과제는 표준 절차(PR·CI·보호 배포·실서비스 확인)를 지난다.
import { DISCRETION_PROFILES } from './ekodi-site-ai-authority.js';
import { OWNER_CONFIRMED_PROFILES } from './ekodi-site-ai-roster.js';
import { verifyGitHubActionsOidc } from './github-actions-oidc.js';
import { ensureSiteAiGovernanceSchema, readSiteAiOperationsJournal, readTaskStates, recordSiteAiActivity, siteAiProfileFor, TASK_STATE_KO } from './site-ai-change-governance.js';
import fleet from './config/site-ai-fleet-inspection.json' with { type: 'json' };

export const SITE_AI_HISTORY_POLICY = 'SITE-AI-WORK-HISTORY-001';
export const SITE_AI_INSPECTION_AUDIENCE = 'ekodi-site-ai-inspection';
const WORKFLOW = 'topmaster-joseph/ekodi-platform/.github/workflows/';
const CHURCH_WORKFLOW = `${WORKFLOW}ekodi-site-ai-self-inspection.yml@`;
const FLEET_WORKFLOW = `${WORKFLOW}ekodi-site-ai-fleet-inspection.yml@`;
const clean = (value, max = 200) => String(value ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const OPEN_STATES = new Set(['human_gate', 'queued', 'retry', 'running', 'executor_ready', 'core_only']);

// 같은 사이트를 가리키는 이름들(화면 주소 · 테넌트 · 개선 등록부). 이력은 어느 이름으로 남았어도 함께 보인다.
const SAME_SITE = Object.freeze([
  ['ekodi-church', 'ekodichurch'], ['ekodimission', 'mission'], ['ekodi-biz', 'ekodibiz'], ['ekodi-lab', 'ekodilab'],
  ['ekodi-cafe', 'ekodicafe'], ['ekoditrade', 'ekodi-trade'], ['cgma', 'cheonggye'], ['cheonggye-local', 'local-cheonggye'],
]);
export function siteHistoryKeys(value = '') {
  const key = clean(value, 80).toLowerCase();
  return SAME_SITE.find(list => list.includes(key)) || [key];
}

// ── 1·2. 자체점검 접수와 단계 판정 ─────────────────────────────────────────
const KIND_KO = Object.freeze({
  error_marker: '오류 표시', centered_layout: '본문이 가운데로 몰림', duplicate_menu: '메뉴 중복', duplicate_control: '같은 버튼 반복',
  embedded_frame: '본문 안 다른 화면 삽입', horizontal_overflow: '가로 넘침', panel_hidden: '본문이 보이지 않음', panel_empty: '본문이 비어 있음',
});
const LAYOUT_CLASSES = new Set(['site_layout', 'site_menu']);
// 고치려면 돈·권한 설정에 손댈 수 있는 화면. 화면 모양 문제가 아니라 '오류'일 때만 최고관리자에게 올린다.
const OWNER_SCREENS = new Set(['finance', 'offerings', 'banking', 'accounting', 'receipts', 'access', 'members', 'tax', 'tax-filing']);
const OWNER_MARKERS = new Set(['auth_wall', 'schema_missing']);
const screenOf = where => (String(where).match(/\/admin\/([a-z-]+)/) || [])[1] || '';

export function siteAiRepairProfile(siteKey = '') {
  const keys = siteHistoryKeys(siteKey);
  const confirmed = keys.map(key => OWNER_CONFIRMED_PROFILES[key]).find(Boolean);
  return confirmed || siteAiProfileFor(keys[0]).profile;
}
export function normalizeFinding(raw = {}) {
  const kind = clean(raw?.kind, 40);
  const where = clean(raw?.where, 120);
  if (!Object.hasOwn(KIND_KO, kind) || !/^\/[a-z0-9/_-]*$/i.test(where)) return null;
  const marker = /^[a-z_]{2,40}$/.test(String(raw?.marker || '')) ? raw.marker : '';
  const repairClass = ['site_layout', 'site_menu', 'site_or_engine', 'sensitive_central'].includes(raw?.repairClass) ? raw.repairClass : 'site_or_engine';
  return { kind, where, marker, repairClass };
}
/** 발견 한 건을 누가 먼저 맡는지. 사이트 AI 재량 안이면 사이트 AI, 넘으면 중앙 AI, 돈·권한이 걸리면 최고관리자. */
export function findingStage(finding, siteKey) {
  if (OWNER_SCREENS.has(screenOf(finding.where)) && finding.kind === 'error_marker' && OWNER_MARKERS.has(finding.marker)) return 'owner';
  const selfRepair = DISCRETION_PROFILES[siteAiRepairProfile(siteKey)]?.autonomous.includes('repair');
  return selfRepair && LAYOUT_CLASSES.has(finding.repairClass) ? 'site_self' : 'central_review';
}
const STAGE_EVENT = Object.freeze({ site_self: 'self_repair_task', central_review: 'central_requested', owner: 'owner_requested' });
const STAGE_ROLE = Object.freeze({ site_self: 'site_ai', central_review: 'central_ai', owner: 'central_ai' });
const describe = list => clean(list.map(f => `${f.where} ${KIND_KO[f.kind]}`).join(', '), 300);

async function openStageTask(db, siteKey, stage) {
  const row = await db.prepare('SELECT task_id FROM site_ai_activity_log WHERE site_key=? AND event=? AND ref_id LIKE \'inspection:%\' AND task_id IS NOT NULL ORDER BY created_at DESC, rowid DESC LIMIT 1')
    .bind(siteKey, STAGE_EVENT[stage]).first();
  if (!row?.task_id) return null;
  const state = (await readTaskStates(db, [row.task_id])).get(row.task_id)?.state;
  return OPEN_STATES.has(state) ? row.task_id : null;
}

export function allowedInspectionSites(workflowRef = '') {
  if (workflowRef.startsWith(CHURCH_WORKFLOW)) return { ekodichurch: 'ekodi-church' };
  if (workflowRef.startsWith(FLEET_WORKFLOW)) return Object.fromEntries(Object.entries(fleet.sites).map(([id, site]) => [id, site.tenant || siteHistoryKeys(id)[0]]));
  return {};
}

export async function receiveSiteInspection(env, body, { workflowRef = '', runId = '', ingest, notifyOwner, now = Date.now() } = {}) {
  const db = env.DB;
  const sites = allowedInspectionSites(workflowRef);
  const siteKey = Object.hasOwn(sites, String(body?.site || '')) ? sites[body.site] : '';
  if (!siteKey) return { status: 403, body: { ok: false, code: 'SITE_AI_INSPECTION_SITE_FORBIDDEN' } };
  const device = body?.device === 'mobile-portrait' ? 'mobile-portrait' : 'desktop';
  const deviceKo = device === 'desktop' ? 'PC' : '휴대폰';
  const audits = Math.min(Math.max(Number(body?.audits) || 0, 0), 60);
  const findings = (Array.isArray(body?.findings) ? body.findings : []).slice(0, 60).map(normalizeFinding).filter(Boolean);
  if (!audits) return { status: 400, body: { ok: false, code: 'SITE_AI_INSPECTION_EMPTY' } };
  await ensureSiteAiGovernanceSchema(db);
  const refId = `inspection:${device}`;
  const log = entry => recordSiteAiActivity(db, { siteKey, actor: 'site_ai', actorRole: 'site_ai', refId, ...entry });
  const last = await db.prepare("SELECT event,detail_json,created_at FROM site_ai_activity_log WHERE site_key=? AND event IN ('self_inspected','inspection_resolved') AND ref_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1").bind(siteKey, refId).first();
  let before = -1;
  try { before = Number(JSON.parse(last?.detail_json || '{}').findings ?? -1); } catch { before = -1; }
  const detail = { findings: findings.length, audits, runId: clean(runId, 40) };
  // 배포 때마다 도는 점검이 '이상 없음'으로 이력을 채우지 않게 하루 한 줄만 남긴다.
  const sameDay = last?.created_at && new Date(now).toISOString().slice(0, 10) === String(last.created_at).slice(0, 10);
  if (findings.length === 0) {
    if (before > 0) await log({ event: 'inspection_resolved', tier: 'site_self', summary: `${deviceKo} 화면 ${audits}개 재점검 — 지난 문제 ${before}건 해결 확인`, detail });
    else if (!sameDay) await log({ event: 'self_inspected', tier: 'site_self', summary: `${deviceKo} 화면 ${audits}개 점검 — 이상 없음`, detail });
    return { status: 200, body: { ok: true, siteKey, findings: 0, stages: {} } };
  }
  await log({ event: 'self_inspected', tier: 'site_self', summary: clean(`${deviceKo} 화면 ${audits}개 점검 — 문제 ${findings.length}건: ${describe(findings)}`, 400), detail });
  const stages = {};
  for (const stage of ['site_self', 'central_review', 'owner']) {
    const list = findings.filter(f => findingStage(f, siteKey) === stage);
    if (!list.length) continue;
    const existing = await openStageTask(db, siteKey, stage);
    if (existing) { stages[stage] = { count: list.length, taskId: existing, attached: true }; continue; }
    const taskId = `task_siteai_inspect_${siteKey}_${stage}_${new Date(now).toISOString().slice(0, 10).replace(/-/g, '')}`;
    const who = { site_self: '사이트 AI 자율개선', central_review: '사이트 AI·중앙 AI 협업 개선', owner: '최고관리자 결정 필요' }[stage];
    let id = null;
    try {
      const task = await ingest(env, {
        taskId, risk: 'normal',
        goal: clean(`[${who}] ${siteKey}: 자체점검에서 찾은 문제 ${list.length}건. ${describe(list)}. 범위: 이 사이트 안에서만. 완료 조건: 고친 뒤 자체점검을 다시 돌려 0건인지 확인.`, 1200),
        target: { surface: 'site-ai-inspection', siteKey },
        delegation: { requestedBy: `site-ai:${siteKey}`, lane: 'standard', releaseRequired: true, siteAiMayMerge: false, siteAiMayDeploy: false },
        context: { policyId: SITE_AI_HISTORY_POLICY, stage, findings: list, runId: clean(runId, 40) },
        event: { id: `${taskId}_event`, kind: 'site_ai_inspection', source: 'site-ai-inspection', summary: clean(`[자체점검] ${siteKey} · ${who} ${list.length}건`, 300),
          changeClass: stage === 'site_self' ? 'green' : 'yellow', actionable: true, requiresHumanDecision: stage === 'owner' },
      });
      id = task?.id || taskId;
    } catch (error) { console.error('Site AI inspection task failed', String(error?.message || error).slice(0, 120)); }
    await log({ event: STAGE_EVENT[stage], actor: STAGE_ROLE[stage], actorRole: STAGE_ROLE[stage], tier: stage, taskId: id,
      summary: clean(`${who} ${list.length}건${id ? '' : ' (과제 등록 실패 — 확인필요)'}: ${describe(list)}`, 400) });
    stages[stage] = { count: list.length, taskId: id, attached: false };
    if (stage === 'owner') { try { await notifyOwner(env, { title: `사이트 AI 결정 요청 · ${siteKey}`, body: describe(list).slice(0, 100), targetPath: '/admin/control' }); } catch {} }
  }
  return { status: 200, body: { ok: true, siteKey, findings: findings.length, stages } };
}

export async function handleSiteInspectionIntake(request, env, { ingest, notifyOwner, verify = verifyGitHubActionsOidc } = {}) {
  const raw = String(request.headers.get('authorization') || '');
  const token = /^Bearer\s+\S/i.test(raw) ? raw.replace(/^Bearer\s+/i, '') : '';
  if (!token) return { status: 401, body: { ok: false, code: 'SITE_AI_INSPECTION_IDENTITY_REQUIRED' } };
  const claims = await verify(token, { audience: SITE_AI_INSPECTION_AUDIENCE, workflowRefPrefix: `${WORKFLOW}ekodi-site-ai-` });
  if (!claims?.ok) return { status: 403, body: { ok: false, code: 'SITE_AI_INSPECTION_IDENTITY_INVALID', reason: clean(claims?.reason, 60) } };
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return { status: 400, body: { ok: false, code: 'SITE_AI_INSPECTION_JSON_REQUIRED' } };
  return receiveSiteInspection(env, body, { workflowRef: claims.workflowRef, runId: claims.runId, ingest, notifyOwner });
}

// ── 3. 이력 조회 ───────────────────────────────────────────────────────────
const CATEGORY = Object.freeze({
  self_inspected: 'inspect', inspection_resolved: 'inspect',
  self_repair_task: 'improve', layout_repaired: 'improve', layout_rolled_back: 'improve', text_proposed: 'improve', text_applied: 'improve',
  text_rejected: 'improve', text_rolled_back: 'improve', build_requested: 'improve', feedback_repair_task: 'improve', user_feedback: 'improve',
  central_requested: 'central', central_approved: 'central', central_rejected: 'central',
  owner_requested: 'owner', site_paused: 'owner', site_resumed: 'owner',
});
const ROLE_KO = Object.freeze({ site_ai: '사이트 AI', central_ai: '중앙 AI', super_admin: '최고관리자', site_admin: '사이트 관리자', visitor: '이용자' });
const RUN_STATE = Object.freeze({
  claimed: ['시작', 'open'], queued: ['대기', 'open'], running: ['진행 중', 'open'], cloud_dispatched: ['진행 중', 'open'], pr_open: ['검사 중', 'open'],
  deployment_verifying: ['운영 확인 중', 'open'], completed: ['완료', 'done'], no_change: ['완료 · 바꿀 것 없음', 'done'], blocked: ['막힘', 'stop'], failed: ['실패', 'stop'],
});

async function improvementRuns(db, keys) {
  try {
    const rows = await db.prepare(`SELECT run_day,state,error,evaluated_at,started_at,updated_at,completed_at,pull_request_number FROM ekodi_site_improvement_runs
      WHERE site_id IN (${keys.map(() => '?').join(',')}) ORDER BY run_day DESC LIMIT 40`).bind(...keys).all();
    return rows.results || [];
  } catch { return null; }
}

export async function readSiteAiHistory(db, siteKey, { limit = 120 } = {}) {
  const keys = siteHistoryKeys(siteKey);
  const journals = [];
  for (const key of keys) journals.push(await readSiteAiOperationsJournal(db, { siteKey: key, limit }));
  const activity = journals.flatMap(j => j.activity);
  const states = await readTaskStates(db, activity.map(a => a.taskId));
  const items = activity.map(a => {
    const state = a.taskId ? states.get(a.taskId)?.state || '' : '';
    return { id: a.id, at: a.createdAt, category: CATEGORY[a.event] || 'improve', who: ROLE_KO[a.actorRole] || '사이트 AI', title: a.eventKo, summary: a.summary,
      status: a.taskId ? (TASK_STATE_KO[state] || '확인필요') : '', progress: a.taskId ? (OPEN_STATES.has(state) ? (state === 'human_gate' ? 'wait' : 'open') : state === 'verified' ? 'done' : 'stop') : '' };
  });
  const runs = await improvementRuns(db, keys);
  for (const run of runs || []) {
    const [status, progress] = RUN_STATE[run.state] || ['확인필요', 'stop'];
    items.push({ id: `run_${run.run_day}`, at: run.completed_at || run.started_at || run.evaluated_at || run.updated_at, category: 'improve', who: '사이트 AI', title: '정기 자율개선',
      summary: clean([`${String(run.run_day).split(':')[0]} 개선 작업`, run.pull_request_number ? `변경 #${Number(run.pull_request_number)}` : '', progress === 'stop' ? run.error : ''].filter(Boolean).join(' · '), 300), status, progress });
  }
  items.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  return { policyId: SITE_AI_HISTORY_POLICY, siteKey: keys[0], improvementLedger: runs !== null, items: items.slice(0, limit),
    waitingOwner: items.filter(i => i.progress === 'wait').length, inProgress: items.filter(i => i.progress === 'open').length };
}

