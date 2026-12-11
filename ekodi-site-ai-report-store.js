// 사이트별AI 보고의 기록과 열람 (EKODI-SITE-AI-REPORT-001)
//
// 2026-12-11. 명부(ekodi-site-ai-roster.js)가 사이트마다 AI 를 세웠지만, 그 AI 가
// 무엇을 보고 무엇을 했는지 남는 곳이 없었다. 개선 고리는 돌아도 최고관리자는
// 듣지 못했고, 모든 작업이 agentId 'chief' 로만 기록되었다.
//
// 이 모듈은 보고를 적고 읽는다. 판단하지 않는다 — 무엇을 보고할지는 명부의
// siteAiReport() 가 정하고, 여기서는 그 결과를 그대로 담는다.
//
// 세 가지를 지킨다.
//   추가 전용   지난 보고를 고치지 않는다. 무엇을 알고 무엇을 결정했는지의 기록이
//               흔들리면 위임의 근거가 사라진다. 읽음 표시만 따로 둔다.
//   증거 요구   어느 개선 실행에서 나온 보고인지(run_day)가 없으면 적지 않는다.
//   막지 않음   보고가 실패해도 개선 작업을 멈추지 않는다. 보고는 기록이고,
//               기록이 개선을 인질로 잡으면 안 된다.

import { SITE_AI_ROSTER_CONTRACT, SUPER_ADMIN_ROLE, isSuperAdminRole } from './ekodi-site-ai-roster.js';

export const SITE_AI_REPORT_CONTRACT = 'ekodi.site-ai.report.v1';

const store = (env = {}) => (env?.DB?.prepare ? env.DB : null);
const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);
/** 달력에 실제로 있는 날짜인가. 13월·2월 30일 같은 것을 거른다. */
function isCalendarDay(text) {
  // Date 왕복이 13월·2월 30일·0일을 모두 거른다. 앞단 범위 검사는 중복이라 두지 않는다
  // — 시험으로 확인할 수 없는 줄은 보호하는 것이 없다.
  const [y, m, d] = text.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const jsonList = value => JSON.stringify((Array.isArray(value) ? value : []).map(v => clean(v, 500)).filter(Boolean).slice(0, 20));

/** 보고 한 건을 적는다. 같은 실행에서 두 번 적지 않는다. */
export async function recordSiteAiReport(env = {}, { report, runDay, taskId = null } = {}) {
  const outcome = reason => Object.freeze({ contract: SITE_AI_REPORT_CONTRACT, recorded: false, reason });
  if (!report || typeof report !== 'object' || report.contract !== SITE_AI_ROSTER_CONTRACT || report.ok !== true) {
    return outcome('report_invalid');
  }
  // 잘라내기로 모양을 만들어내지 못하게 원문을 그대로 본다. '2026-13-99x' 를 10자로
  // 자르면 모양은 맞지만 13월 99일이다. 달력에 있는 날짜만 받는다.
  const day = String(runDay ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isCalendarDay(day)) return outcome('run_day_required');

  const db = store(env);
  if (!db) return outcome('report_store_unavailable');

  const task = clean(taskId, 120) || '';
  const id = 'site-ai-report:' + report.aiId + ':' + day + (task ? ':' + task : '');
  try {
    await db.prepare(
      'INSERT INTO site_ai_report (id,ai_id,site_id,site_name,canonical_url,reports_to,observed,acted,proposed,decision_needed,proposals_withheld,covenant_reason,run_day,task_id,created_at) ' +
      'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING'
    ).bind(
      id, report.aiId, report.siteId, clean(report.name, 180), clean(report.canonicalUrl, 500),
      SUPER_ADMIN_ROLE,
      jsonList(report.observed), jsonList(report.acted), jsonList(report.proposed), jsonList(report.decisionNeeded),
      report.proposalsWithheld === true ? 1 : 0,
      clean(report.covenantReason, 120) || null,
      day, task || null, new Date().toISOString()
    ).run();
    return Object.freeze({ contract: SITE_AI_REPORT_CONTRACT, recorded: true, id, aiId: report.aiId, siteId: report.siteId });
  } catch (error) {
    // 표가 아직 없거나 쓰기가 실패해도 개선 작업을 멈추지 않는다.
    return Object.freeze({ contract: SITE_AI_REPORT_CONTRACT, recorded: false, reason: 'report_write_failed', detail: clean(error?.message, 200) });
  }
}

const parseList = value => {
  try {
    const parsed = JSON.parse(String(value ?? '[]'));
    return Object.freeze(Array.isArray(parsed) ? parsed.map(v => clean(v, 500)).filter(Boolean) : []);
  } catch { return Object.freeze([]); }
};

/** 보고 한 줄을 사람이 읽을 모양으로. 빈 자리도 자리로 남긴다. */
export function presentSiteAiReportRow(row = {}) {
  return Object.freeze({
    id: clean(row.id, 240),
    aiId: clean(row.ai_id, 160),
    siteId: clean(row.site_id, 120),
    name: clean(row.site_name, 180),
    canonicalUrl: clean(row.canonical_url, 500),
    reportsTo: clean(row.reports_to, 80) || SUPER_ADMIN_ROLE,
    observed: parseList(row.observed),
    acted: parseList(row.acted),
    proposed: parseList(row.proposed),
    decisionNeeded: parseList(row.decision_needed),
    proposalsWithheld: row.proposals_withheld === 1 || row.proposals_withheld === true,
    covenantReason: clean(row.covenant_reason, 120) || null,
    runDay: clean(row.run_day, 10) || null,
    taskId: clean(row.task_id, 120) || null,
    createdAt: clean(row.created_at, 40) || null,
    acknowledged: !!clean(row.acknowledged_at, 40),
    acknowledgedBy: clean(row.acknowledged_by, 180) || null,
  });
}

/** 최고관리자가 볼 최근 보고. 아직 읽지 않은 것과 결정이 필요한 것을 앞세운다. */
export async function readSiteAiReports(env = {}, { limit = 30, pendingOnly = false } = {}) {
  const db = store(env);
  if (!db) return Object.freeze({ contract: SITE_AI_REPORT_CONTRACT, available: false, reason: 'report_store_unavailable', reports: Object.freeze([]) });
  const take = Number.isInteger(limit) && limit > 0 && limit <= 200 ? limit : 30;
  try {
    const sql = pendingOnly === true
      ? 'SELECT * FROM site_ai_report WHERE acknowledged_at IS NULL ORDER BY created_at DESC LIMIT ?'
      : 'SELECT * FROM site_ai_report ORDER BY created_at DESC LIMIT ?';
    const result = await db.prepare(sql).bind(take).all();
    const rows = (result?.results || []).map(presentSiteAiReportRow);
    return Object.freeze({
      contract: SITE_AI_REPORT_CONTRACT,
      available: true,
      reportsTo: SUPER_ADMIN_ROLE,
      // 결정이 필요한 보고가 몇 건인지 한눈에. 목록을 다 읽지 않아도 보이게 한다.
      decisionNeededCount: rows.filter(r => r.decisionNeeded.length > 0).length,
      unacknowledgedCount: rows.filter(r => !r.acknowledged).length,
      reports: Object.freeze(rows),
    });
  } catch (error) {
    // 표가 아직 없으면 '보고가 없다' 가 아니라 '아직 읽을 수 없다' 로 말한다.
    return Object.freeze({ contract: SITE_AI_REPORT_CONTRACT, available: false, reason: 'report_read_failed', detail: clean(error?.message, 200), reports: Object.freeze([]) });
  }
}

/** 최고관리자가 읽었음을 표시한다. 보고 내용은 건드리지 않는다. */
export async function acknowledgeSiteAiReport(env = {}, { id, actorRole, actorName } = {}) {
  const outcome = reason => Object.freeze({ contract: SITE_AI_REPORT_CONTRACT, acknowledged: false, reason });
  if (!isSuperAdminRole(actorRole)) return outcome('actor_not_super_admin');
  const key = clean(id, 240);
  if (!key) return outcome('id_required');
  const name = clean(actorName, 180);
  if (!name) return outcome('actor_name_required');

  const db = store(env);
  if (!db) return outcome('report_store_unavailable');
  try {
    // 이미 읽은 보고의 표시를 바꾸지 않는다 — 누가 먼저 읽었는지가 기록이다.
    await db.prepare('UPDATE site_ai_report SET acknowledged_at=?,acknowledged_by=? WHERE id=? AND acknowledged_at IS NULL')
      .bind(new Date().toISOString(), name, key).run();
    return Object.freeze({ contract: SITE_AI_REPORT_CONTRACT, acknowledged: true, id: key, by: name });
  } catch (error) {
    return outcome('acknowledge_failed');
  }
}
