// SEARCH-EXPOSURE-FIX-20261128 / item 4 (operator approval 2026-11-29)
// 홈페이지 신청의 첫 답변·3일·7일 후속 기한이 지나면 최고관리자 휴대폰으로 한 번씩만 알린다.
// - 읽기: Supabase homepage_followup_queue() — 이름·연락처 없이 참조값·접수시각·상태만 받는다.
// - 기한 계산은 영업 초안과 같은 buildHomepageSalesPlan 기준(다음 영업일 18:00 KST, +3일, +7일).
// - 같은 신청·같은 단계는 D1 기록으로 한 번만 알린다. 실패해도 다음 주기에 다시 시도한다.
import { buildHomepageSalesPlan } from './homepage-sales-automation.js';

const STAGE_LABELS = Object.freeze({
  'first-response': '첫 답변 기한 경과',
  'followup-3d': '3일 후속 확인 기한 경과',
  'followup-7d': '7일 보류·종료 확인 기한 경과',
});
const PRICING = { plans: { S1: { name: 'S1', scope: '' } } };
const AUDIENCES = [{ id: 'default', name: '', guide: '' }];
const ESTIMATE = () => ({ contract: 'monthly', monthly: 0, yearly: 0, setup: 0, firstPayment: 0, lines: [], discountRate: 0 });

/** 지금까지 지난 가장 늦은 후속 단계. 없으면 null. */
export function homepageFollowupStage(item = {}, now = Date.now()) {
  if (!['received', 'provisioned'].includes(item.status)) return null;
  const plan = buildHomepageSalesPlan({ created_at: item.created_at, status: item.status, site_slug: item.status === 'provisioned' ? 'x' : '' }, PRICING, AUDIENCES, ESTIMATE, now);
  let stage = null;
  for (const task of plan.tasks) if (task.dueAt && Date.parse(task.dueAt) < Number(now)) stage = task.id;
  return stage;
}

export async function runHomepageFollowupAlerts(env = {}, { now = Date.now(), transport = fetch, notify } = {}) {
  // notify 는 호출 측(Control API)이 operator-notify 의 sendOperatorNotice 를 넘긴다(cloudflare:workers 의존 분리).
  if (typeof notify !== 'function') return { ok: false, code: 'NOTIFY_UNAVAILABLE' };
  if (String(env.HOMEPAGE_FOLLOWUP_ALERTS_ENABLED ?? 'true').toLowerCase() === 'false') return { ok: true, skipped: 'disabled' };
  const base = env.MY_SUPABASE_URL, key = env.MY_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key || !env.DB?.prepare) return { ok: false, code: 'NOT_CONFIGURED' };
  const response = await transport(`${base}/rest/v1/rpc/homepage_followup_queue`, {
    method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: '{}', cache: 'no-store',
  });
  if (!response.ok) return { ok: false, code: `QUEUE_HTTP_${response.status}` };
  const queue = await response.json().catch(() => null);
  if (!Array.isArray(queue)) return { ok: false, code: 'QUEUE_INVALID' };
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS homepage_followup_alerts (alert_key TEXT PRIMARY KEY, stage TEXT NOT NULL, alerted_at TEXT NOT NULL)').run();
  const fresh = [];
  for (const item of queue.slice(0, 200)) {
    const ref = String(item?.ref || '');
    if (!/^[0-9a-f]{16}$/.test(ref)) continue;
    const stage = homepageFollowupStage(item, now);
    if (!stage) continue;
    const seen = await env.DB.prepare('SELECT 1 AS hit FROM homepage_followup_alerts WHERE alert_key=?').bind(`${ref}:${stage}`).first();
    if (!seen) fresh.push({ ref, stage });
  }
  if (!fresh.length) return { ok: true, alerted: 0, open: queue.length };
  const counts = {};
  for (const { stage } of fresh) counts[stage] = (counts[stage] || 0) + 1;
  const lines = Object.entries(STAGE_LABELS).filter(([id]) => counts[id]).map(([id, label]) => `${label} ${counts[id]}건`);
  lines.push(`열린 신청 전체 ${queue.length}건 · 연락 여부는 관리 화면에서 확인`);
  const sent = await notify(env, { source: 'homepage', subject: '홈페이지 신청 후속 기한 알림', lines, link: 'https://ekodi.kr/homepage/admin' });
  if (!sent?.ok) return { ok: false, code: sent?.code || 'NOTIFY_FAILED', pending: fresh.length };
  const at = new Date(Number(now)).toISOString();
  for (const { ref, stage } of fresh) {
    await env.DB.prepare('INSERT OR IGNORE INTO homepage_followup_alerts(alert_key,stage,alerted_at) VALUES(?,?,?)').bind(`${ref}:${stage}`, stage, at).run();
  }
  return { ok: true, alerted: fresh.length, open: queue.length };
}
