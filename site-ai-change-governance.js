// EKODI Site AI change governance (EKODI-SITE-AI-CHANGE-GOV-001)
//
// Owner instruction (2026-12-06 18:19 KST): 각 사이트 AI가 '관측·초안·문구 수선' 뿐만 아니라
// 코드·메뉴·스타일 수정도 스스로 할 수 있도록 범위를 넓히고, 핵심적인 문제는 중앙 AI와 협의해
// 검토·승인을 받는다. 최고관리자는 어떤 사이트 AI가 무엇을 했고 하고 있는지 기록·운영 관리한다.
//
// 세 단계(tier)
//   site_self       — 문구(머리글·바닥글 9개 항목). 사이트 AI 제안 → 같은 사이트 관리자 미리보기 승인 → 즉시 적용·되돌리기.
//   central_review  — 자기 사이트의 코드·메뉴·스타일. 사이트 AI가 요청 → 중앙 AI 결정적 검토(비용 0)
//                     → 승인되면 중앙 명령 원장에 개발 과제로 등록(사람 대기 없음) → 표준 PR·CI·스테이징·
//                     보호 배포·실서비스 확인·자동 되돌림. 사이트 AI는 병합·배포 권한이 없다.
//   owner           — 결제·권한·도메인·비밀값·법적 고지·사이트 공개/삭제·헌법·여러 사이트 공통,
//                     금전 사이트의 구조 변경, 언약 바닥이 깨진 사이트. 최고관리자 1회 결정(기존 human gate).
//
// 이 모듈은 실행을 허가하지 않는다. 중앙 검토 '승인'은 표준 릴리스 절차에 과제를 올리는 것까지다
// (헌법 8D: 사이트 AI는 언제나 표준 절차). 기록은 추가 전용(site_ai_activity_log)이다.

import { DISCRETION_PROFILES, SITE_AI_SCOPE } from './ekodi-site-ai-authority.js';
import { covenantActionConstraint } from './ekodi-covenant-objectives.js';

export const SITE_AI_CHANGE_GOVERNANCE_ID = 'EKODI-SITE-AI-CHANGE-GOV-001';
export const SITE_AI_CHANGE_GOVERNANCE_VERSION = '2026-12-06.1';

export const SITE_AI_CHANGE_TIERS = Object.freeze({
  site_self: Object.freeze({ ko: '사이트 AI 자율(관리자 승인)', approver: 'site_admin' }),
  central_review: Object.freeze({ ko: '중앙 AI 검토·승인', approver: 'central_ai' }),
  owner: Object.freeze({ ko: '최고관리자 결정', approver: 'super_admin' }),
});

// 핵심 문제: 사이트 AI도 중앙 AI도 혼자 결정하지 않는다.
export const OWNER_CHANGE_RULES = Object.freeze([
  Object.freeze({ id: 'money', label: '결제·금전', re: /(결제|환불|정산|송금|이체|계좌|요금제|구독료|가격\s*(변경|인상|인하)|MID|토스페이|카드\s*결제|적립금|포인트\s*(지급|차감)|payment|refund|payout|checkout)/i }),
  Object.freeze({ id: 'access', label: '로그인·권한', re: /(로그인|비밀번호|권한|관리자\s*(추가|지정|삭제|변경|등록)|회원\s*(삭제|탈퇴|정지)|본인\s*인증|login|password|permission|oauth)/i }),
  Object.freeze({ id: 'domain', label: '도메인·주소', re: /(도메인|DNS|리다이렉트|redirect|domain|사이트\s*주소\s*변경|URL\s*변경)/i }),
  Object.freeze({ id: 'secret', label: '비밀값', re: /(api\s*키|api[_ -]?key|액세스\s*토큰|access[_ -]?token|비밀값|비밀키|secret|credential)/i }),
  Object.freeze({ id: 'legal', label: '법적 고지·식별번호', re: /(사업자\s*등록\s*번호|고유\s*번호|통신판매업|이용\s*약관|개인정보\s*처리\s*방침|저작권)/i }),
  Object.freeze({ id: 'lifecycle', label: '사이트 공개·삭제', re: /(사이트\s*(삭제|폐쇄|비공개|공개\s*전환)|전체\s*삭제|점검\s*화면|데이터\s*(삭제|초기화))/i }),
  Object.freeze({ id: 'platform', label: '여러 사이트·플랫폼 공통', re: /(모든\s*사이트|전체\s*사이트|다른\s*사이트|플랫폼\s*(전체|공통)|공통\s*(모듈|헤더|푸터|머리글|바닥글)|헌법|강제\s*실행\s*규칙|constitution)/i }),
]);

// 사이트 AI가 중앙 검토를 거쳐 스스로 해낼 수 있는 일(자기 사이트 한정).
export const BUILD_CHANGE_RULES = Object.freeze([
  Object.freeze({ id: 'menu', label: '메뉴', re: /(메뉴|내비|네비|navigation|\bnav\b|탭\s*(추가|순서|이름|삭제)|바로\s*가기)/i }),
  Object.freeze({ id: 'style', label: '스타일', re: /(색상|색깔|색을|글꼴|폰트|글자\s*(크기|색)|여백|배경|스타일|테마|\bcss\b|버튼\s*(모양|색)|레이아웃|디자인|정렬|간격)/i }),
  Object.freeze({ id: 'code', label: '코드·기능', re: /(코드|스크립트|자바\s*스크립트|javascript|\bhtml\b|새\s*(페이지|기능|섹션|화면)|기능\s*(추가|개발|수정)|화면\s*(구성|구조)|게시판\s*(추가|만들)|양식\s*(추가|만들)|입력\s*폼|배포|deploy|<\s*\/?\s*[a-z])/i }),
]);

const SENSITIVE_RE = /(주민\s*등록\s*번호|주민번호|여권\s*번호|카드\s*번호|보안\s*코드|cvv|비밀번호\s*[:=])/i;
const OPEN_REQUEST_LIMIT = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const clean = (value, max = 2000) => String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
const nowIso = () => new Date().toISOString();
const newId = prefix => `${prefix}_${(crypto.randomUUID?.() || `${Date.now()}${Math.random().toString(16).slice(2)}`).replace(/-/g, '').slice(0, 24)}`;
function parseJson(value, fallback) { try { return JSON.parse(value); } catch { return fallback; } }

// 사이트 키(사이트 관리자 화면의 canonical subject) → 사이트 AI 재량 등록부 키.
const AUTHORITY_ALIASES = Object.freeze({
  'ekodi-church': 'church', ekodichurch: 'church', church: 'church',
  mission: 'mission', ekodimission: 'mission',
  books: 'books', publishing: 'books',
  seonammedi: 'seonammedi',
  'local-commerce': 'local-commerce',
  jubilee: 'jubilee', open: 'open',
  'ekodi-biz': 'biz', biz: 'biz',
  mall: 'mall', ekodimall: 'mall',
});
// 등록부에 없지만 금전이 흐르는 사이트(매장 주문·결제). 구조 변경은 최고관리자 결정.
const MONEY_SITES = new Set(['jadam', 'pizzamaru', 'yogurt', 'bbqcg', 'bbq-cheonggye', 'ekodipay', 'pay', 'funding', 'invest', 'finance', 'qtin']);

export function siteAiProfileFor(siteKey = '') {
  const key = clean(siteKey, 80).toLowerCase();
  const authorityId = AUTHORITY_ALIASES[key] || null;
  if (authorityId && SITE_AI_SCOPE[authorityId]) return Object.freeze({ authorityId, profile: SITE_AI_SCOPE[authorityId].profile, registered: true });
  if (MONEY_SITES.has(key)) return Object.freeze({ authorityId: null, profile: 'money', registered: false });
  // 등록부에 없는 일반 사이트는 '사람 모임'과 같은 신중한 재량으로 본다.
  return Object.freeze({ authorityId: null, profile: 'community', registered: false });
}

/** 지시 한 건을 세 단계 중 하나로 분류한다(순수 함수). */
export function classifySiteAiChange({ instruction = '', siteKey = '' } = {}) {
  const text = clean(instruction, 1600);
  const ownerCategories = OWNER_CHANGE_RULES.filter(rule => rule.re.test(text)).map(rule => Object.freeze({ id: rule.id, label: rule.label }));
  const kinds = BUILD_CHANGE_RULES.filter(rule => rule.re.test(text)).map(rule => Object.freeze({ id: rule.id, label: rule.label }));
  const site = siteAiProfileFor(siteKey);
  const sensitive = SENSITIVE_RE.test(text);
  let tier = 'site_self';
  let reason = 'text_only';
  if (ownerCategories.length) { tier = 'owner'; reason = 'core_category'; }
  else if (kinds.length && site.profile === 'money') { tier = 'owner'; reason = 'money_site_structure'; }
  else if (kinds.length) { tier = 'central_review'; reason = 'site_build_change'; }
  return Object.freeze({
    policyId: SITE_AI_CHANGE_GOVERNANCE_ID,
    tier,
    tierKo: SITE_AI_CHANGE_TIERS[tier].ko,
    reason,
    kinds: Object.freeze(kinds),
    ownerCategories: Object.freeze(ownerCategories),
    profile: site.profile,
    profileKo: DISCRETION_PROFILES[site.profile]?.ko || null,
    authorityId: site.authorityId,
    sensitive,
  });
}

// 지시에 적힌 경로가 자기 사이트 밖을 가리키는지 본다. /<site>/... 와 상대 표현만 허용.
export function foreignPathsIn(instruction = '', ownPaths = '') {
  const own = (Array.isArray(ownPaths) ? ownPaths : String(ownPaths || '').split(','))
    .map(path => clean(path, 120).replace(/\/+$/, '').toLowerCase()).filter(path => /^\/[a-z0-9]/.test(path));
  const found = String(instruction || '').match(/(?:^|[\s"'(])\/(?!\/)[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9_./-]*)?/gi) || [];
  const paths = [...new Set(found.map(value => value.trim().replace(/^["'(]/, '').replace(/[.,)]+$/, '').toLowerCase()))];
  return paths.filter(path => !own.some(base => path === base || path.startsWith(`${base}/`)));
}

/**
 * 중앙 AI 검토(결정적·비용 0). 판정: approved | needs_owner | rejected.
 * approved 는 '표준 릴리스 절차에 개발 과제로 올린다'는 뜻이지 실행·배포 허가가 아니다.
 */
export function centralReviewSiteAiChange({ classification, instruction = '', siteKey = '', canonicalPath = '', openRequests = 0, scorecard = null } = {}) {
  const checks = [];
  const add = (id, ok, note = '') => checks.push(Object.freeze({ id, ok, note }));
  const text = clean(instruction, 1600);
  let verdict = 'approved';
  let reason = 'central_review_passed';
  const escalate = why => { if (verdict === 'approved') { verdict = 'needs_owner'; reason = why; } };
  const reject = why => { verdict = 'rejected'; reason = why; };

  if (!classification || classification.tier === 'site_self') { reject('not_a_build_change'); add('tier', false, '문구 수정은 사이트 관리자 승인으로 처리합니다.'); }
  else add('tier', true, classification.tierKo);
  if (text.length < 6) { reject('instruction_too_short'); add('instruction', false, '무엇을 어떻게 바꿀지 조금 더 구체적으로 적어 주세요.'); }
  else add('instruction', true);
  if (classification?.sensitive || SENSITIVE_RE.test(text)) { reject('sensitive_input'); add('sensitive', false, '민감정보는 다루지 않습니다.'); }
  else add('sensitive', true);
  if (Number(openRequests) >= OPEN_REQUEST_LIMIT) { reject('open_request_limit'); add('queue', false, `진행 중인 개발 요청이 ${OPEN_REQUEST_LIMIT}건입니다. 끝난 뒤 다시 요청해 주세요.`); }
  else add('queue', true, `진행 중 ${Number(openRequests) || 0}건`);

  if (classification?.tier === 'owner') { escalate(classification.reason); add('core_category', false, classification.ownerCategories.map(c => c.label).join(', ') || '금전 사이트 구조 변경'); }
  else add('core_category', true);

  const foreign = foreignPathsIn(text, [canonicalPath, siteKey ? `/${siteKey}` : '', classification?.authorityId ? `/${classification.authorityId}` : '']);
  if (foreign.length) { escalate('cross_site_paths'); add('own_site_scope', false, `자기 사이트 밖 경로: ${foreign.slice(0, 3).join(', ')}`); }
  else add('own_site_scope', true, canonicalPath || siteKey);

  // 언약 바닥: 등록된 사이트에 성적표가 있고 바닥이 깨졌으면 최고관리자에게. 성적표가 없으면 기록만 남긴다.
  if (classification?.authorityId && scorecard) {
    const covenant = covenantActionConstraint({ action: { site: classification.authorityId }, scorecard });
    if (covenant.highImpact) { escalate(covenant.reason); add('covenant_floor', false, covenant.reason); }
    else add('covenant_floor', true);
  } else add('covenant_floor', true, classification?.authorityId ? 'covenant_unmeasured_advisory' : 'unregistered_site');

  return Object.freeze({
    policyId: SITE_AI_CHANGE_GOVERNANCE_ID,
    reviewer: 'ekodi_central_ai',
    verdict,
    reason,
    checks: Object.freeze(checks),
    releasePlan: Object.freeze({
      lane: 'standard',
      agent: `site-ai:${clean(siteKey, 80)}`,
      scope: clean(canonicalPath, 120) || null,
      ownerWait: verdict === 'needs_owner',
      retainedSafeguards: Object.freeze(['required_ci', 'staging', 'guarded_deployment', 'production_verification', 'automatic_rollback', 'audit_event']),
      siteAiMayMerge: false,
      siteAiMayDeploy: false,
    }),
    executionAuthorized: false,
  });
}

// ---------------------------------------------------------------------------
// Ledger: change requests + append-only activity log (최고관리자 작업 기록)

export async function ensureSiteAiGovernanceSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS site_ai_change_requests (
      id TEXT PRIMARY KEY,
      site_key TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      instruction TEXT NOT NULL DEFAULT '',
      kinds_json TEXT NOT NULL DEFAULT '[]',
      tier TEXT NOT NULL,
      verdict TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      checks_json TEXT NOT NULL DEFAULT '[]',
      task_id TEXT,
      proposal_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_site_ai_change_requests_site ON site_ai_change_requests(site_key, created_at DESC)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS site_ai_activity_log (
      id TEXT PRIMARY KEY,
      site_key TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT '',
      actor_role TEXT NOT NULL DEFAULT 'site_ai',
      event TEXT NOT NULL,
      tier TEXT NOT NULL DEFAULT '',
      ref_id TEXT,
      task_id TEXT,
      summary TEXT NOT NULL DEFAULT '',
      detail_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_site_ai_activity_site ON site_ai_activity_log(site_key, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_site_ai_activity_time ON site_ai_activity_log(created_at DESC)'),
  ]);
}

export const SITE_AI_ACTIVITY_EVENTS = Object.freeze({
  text_proposed: '문구 수정안 작성',
  text_applied: '문구 적용',
  text_rejected: '문구 제안 취소',
  text_rolled_back: '문구 되돌림',
  build_requested: '코드·메뉴·스타일 수정 요청',
  central_approved: '중앙 AI 검토 승인 → 개발 과제 등록',
  central_rejected: '중앙 AI 검토 반려',
  owner_requested: '최고관리자 결정 요청',
  site_paused: '사이트 AI 일시정지',
  site_resumed: '사이트 AI 재가동',
  layout_repaired: '관리자 화면 자율 수리',
  layout_rolled_back: '관리자 화면 수리 되돌림',
  user_feedback: '이용자 불편 신고 접수',
  feedback_repair_task: '불편 신고 수리 작업 등록',
  self_inspected: '자율점검',
  inspection_resolved: '재점검 해결 확인',
  self_repair_task: '사이트 AI 자율개선 시작',
  central_requested: '중앙 AI 협업 요청',
});

/** 추가 전용 기록. 기록 실패가 사이트 작업을 막지 않는다. */
export async function recordSiteAiActivity(db, entry = {}) {
  if (!db?.prepare) return null;
  const event = clean(entry.event, 60);
  if (!SITE_AI_ACTIVITY_EVENTS[event]) return null;
  const id = newId('sal');
  try {
    await db.prepare(`INSERT INTO site_ai_activity_log(id,site_key,actor,actor_role,event,tier,ref_id,task_id,summary,detail_json,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind(id, clean(entry.siteKey, 80), clean(entry.actor, 240), clean(entry.actorRole || 'site_ai', 40), event,
      clean(entry.tier, 40), entry.refId ? clean(entry.refId, 80) : null, entry.taskId ? clean(entry.taskId, 160) : null,
      clean(entry.summary || SITE_AI_ACTIVITY_EVENTS[event], 400), JSON.stringify(entry.detail || {}).slice(0, 4000), nowIso()).run();
    return id;
  } catch (error) {
    console.error('Site AI activity log failed', String(error?.message || error).slice(0, 120));
    return null;
  }
}

export async function countOpenSiteAiChangeRequests(db, siteKey) {
  const since = new Date(Date.now() - 14 * DAY_MS).toISOString();
  const row = await db.prepare(`SELECT COUNT(*) AS c FROM site_ai_change_requests WHERE site_key=? AND verdict IN ('approved','needs_owner') AND created_at>=?`).bind(siteKey, since).first();
  return Number(row?.c || 0);
}

export async function insertSiteAiChangeRequest(db, record) {
  const id = record.id || newId('scr');
  const now = nowIso();
  await db.prepare(`INSERT INTO site_ai_change_requests(id,site_key,actor_email,instruction,kinds_json,tier,verdict,reason,checks_json,task_id,proposal_id,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id, clean(record.siteKey, 80), clean(record.actor, 240), clean(record.instruction, 1600),
    JSON.stringify(record.kinds || []), clean(record.tier, 40), clean(record.verdict, 40), clean(record.reason, 120),
    JSON.stringify(record.checks || []), record.taskId || null, record.proposalId || null, now, now).run();
  return id;
}

// 중앙 명령 원장 과제 상태 → 사람이 읽는 진행 단계.
export const TASK_STATE_KO = Object.freeze({
  human_gate: '최고관리자 결정 대기', queued: '개발 대기', retry: '재시도 대기', running: '개발 진행 중',
  executor_ready: '실행기 인계', core_only: '핵심 실행기 대기', verified: '완료(검증)', ignored: '종료',
  auto_blocked: '자동 차단', degraded: '부분 완료', failed: '실패',
});
const OPEN_TASK_STATES = new Set(['human_gate', 'queued', 'retry', 'running', 'executor_ready', 'core_only']);

export async function readTaskStates(db, ids = []) {
  const unique = [...new Set(ids.filter(Boolean))].slice(0, 100);
  if (!unique.length) return new Map();
  try {
    const rows = await db.prepare(`SELECT id,state,updated_at FROM ai_command_tasks WHERE id IN (${unique.map(() => '?').join(',')})`).bind(...unique).all();
    return new Map((rows.results || []).map(row => [row.id, { state: row.state, updatedAt: row.updated_at }]));
  } catch {
    return new Map();
  }
}

/** 최고관리자용: 사이트 AI가 무엇을 했고(완료) 무엇을 하고 있는지(진행 중) 한 번에. */
export async function readSiteAiOperationsJournal(db, { siteKey = '', limit = 60 } = {}) {
  await ensureSiteAiGovernanceSchema(db);
  const max = Math.min(Math.max(Number(limit) || 60, 1), 200);
  const key = clean(siteKey, 80);
  const activity = key
    ? await db.prepare('SELECT * FROM site_ai_activity_log WHERE site_key=? ORDER BY created_at DESC, rowid DESC LIMIT ?').bind(key, max).all()
    : await db.prepare('SELECT * FROM site_ai_activity_log ORDER BY created_at DESC, rowid DESC LIMIT ?').bind(max).all();
  const since = new Date(Date.now() - 30 * DAY_MS).toISOString();
  const requests = key
    ? await db.prepare('SELECT * FROM site_ai_change_requests WHERE site_key=? AND created_at>=? ORDER BY created_at DESC, rowid DESC LIMIT 50').bind(key, since).all()
    : await db.prepare('SELECT * FROM site_ai_change_requests WHERE created_at>=? ORDER BY created_at DESC, rowid DESC LIMIT 100').bind(since).all();
  const requestRows = requests.results || [];
  const states = await readTaskStates(db, requestRows.map(row => row.task_id));
  const changeRequests = requestRows.map(row => {
    const task = row.task_id ? states.get(row.task_id) : null;
    const taskState = task?.state || null;
    const progress = row.verdict === 'rejected' ? 'done' : taskState ? (OPEN_TASK_STATES.has(taskState) ? 'in_progress' : 'done') : 'in_progress';
    return {
      id: row.id, siteKey: row.site_key, actor: row.actor_email, instruction: row.instruction,
      kinds: parseJson(row.kinds_json, []), tier: row.tier, verdict: row.verdict, reason: row.reason,
      checks: parseJson(row.checks_json, []), taskId: row.task_id || null,
      taskState, taskStateKo: taskState ? (TASK_STATE_KO[taskState] || taskState) : (row.task_id ? '확인필요' : null),
      progress, createdAt: row.created_at,
    };
  });
  return {
    policyId: SITE_AI_CHANGE_GOVERNANCE_ID,
    version: SITE_AI_CHANGE_GOVERNANCE_VERSION,
    inProgress: changeRequests.filter(item => item.progress === 'in_progress'),
    changeRequests,
    activity: (activity.results || []).map(row => ({
      id: row.id, siteKey: row.site_key, actor: row.actor, actorRole: row.actor_role, event: row.event,
      eventKo: SITE_AI_ACTIVITY_EVENTS[row.event] || row.event, tier: row.tier, refId: row.ref_id, taskId: row.task_id,
      summary: row.summary, createdAt: row.created_at,
    })),
  };
}

export function describeSiteAiChangeGovernance() {
  return Object.freeze({
    policyId: SITE_AI_CHANGE_GOVERNANCE_ID,
    version: SITE_AI_CHANGE_GOVERNANCE_VERSION,
    tiers: SITE_AI_CHANGE_TIERS,
    siteSelf: '문구(머리글·바닥글) — 사이트 관리자 미리보기 승인 후 즉시 적용, 한 번에 되돌리기',
    centralReview: BUILD_CHANGE_RULES.map(rule => rule.label),
    owner: OWNER_CHANGE_RULES.map(rule => rule.label).concat(['금전 사이트 구조 변경', '언약 바닥이 깨진 사이트']),
    record: 'D1 site_ai_activity_log(추가 전용) + site_ai_change_requests, 최고관리자 화면 ekodi.kr/admin/control',
  });
}
