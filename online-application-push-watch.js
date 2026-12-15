// EKODI-ONLINE-APPLICATION-PUSH-001 (2026-12-15 회장 요청: 온라인 신청이 들어오면 휴대폰 알림, 모든 온라인 신청)
// 10분 주기 cron 에서 Supabase 의 ekodi_operator_online_applications(p_since,p_until) 로 "새 신청 건수"만 받아
// 운영자(최고관리자) 휴대폰으로 웹 푸시를 보낸다.
// - 개인정보는 받지도 보내지도 않는다(함수가 종류·건수·시각만 돌려준다).
// - 처음 실행은 기준 시각만 기록하고 알리지 않는다(과거 신청 폭탄 방지). 이후 구간(이전 기준~이번 실행)만 본다.
// - 끄기: OPERATOR_APPLICATION_PUSH_ENABLED="false".
import { sendOperatorPush, operatorPushReady } from './operator-push.js';

const SITE_LABELS = Object.freeze({
  cgma: '청계면상인회', mnubiz: '목대 경영동문회', guro: '구로마을', insurance: '에코디보험', singles: '에코디 동행',
  homepage: '홈페이지 구독', jubilee: '희년세상협동조합', open: '열린유통협동조합', church: '에코디교회', mission: '에코디선교회'
});
const KIND_LABELS = Object.freeze({
  cgma_assembly: ['총회 참가신청', '/cgma/programs/assembly/2026/?tab=%EC%B0%B8%EC%84%9D%EA%B4%80%EB%A6%AC'],
  cgma_ai_edu: ['AI 교육 신청', '/cgma/admin'],
  cgma_festival_booth: ['축제 부스 신청', '/cgma/admin/booths'],
  cgma_festival_coupon: ['축제 쿠폰 가맹 신청', '/cgma/admin'],
});

export function describeKind(kind) {
  const k = String(kind || '');
  if (KIND_LABELS[k]) return { label: KIND_LABELS[k][0], path: KIND_LABELS[k][1] };
  if (k.startsWith('access:')) {
    const site = k.slice(7).replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
    const name = SITE_LABELS[site] || site || '사이트';
    return { label: `회원 신청 · ${name}`, path: site === 'cgma' ? '/cgma/admin/applications' : '/admin/control' };
  }
  return { label: '온라인 신청', path: '/admin/control' };
}

/** 개인정보 없는 알림 문구. rows: [{kind,count,latest}] */
export function buildApplicationPush(rows) {
  const items = (Array.isArray(rows) ? rows : [])
    .map(r => ({ ...describeKind(r?.kind), count: Math.max(0, Math.floor(Number(r?.count) || 0)) }))
    .filter(r => r.count > 0);
  if (!items.length) return null;
  const total = items.reduce((n, r) => n + r.count, 0);
  const shown = items.slice(0, 6);
  const more = items.length - shown.length;
  return {
    title: items.length === 1 ? `새 ${items[0].label} ${total}건` : `새 온라인 신청 ${total}건`,
    body: shown.map(r => `${r.label} ${r.count}건`).join('\n') + (more > 0 ? `\n외 ${more}종류` : ''),
    targetPath: items.length === 1 || items.every(r => r.path === items[0].path) ? items[0].path : (items.every(r => r.path.startsWith('/cgma/')) ? '/cgma/admin' : '/admin/control'),
  };
}

function supabaseSource(env) {
  let origin = '';
  try { const u = new URL(String(env?.POINTS_SUPABASE_URL || '')); if (u.protocol === 'https:' && u.hostname === 'renzehysxirjilvdxacv.supabase.co') origin = u.origin; } catch {}
  const key = String(env?.POINTS_SERVICE_ROLE_KEY || '');
  if (!origin || !key || String(env?.POINTS_SOURCE_ENV || 'production') !== 'production') return null;
  const headers = { apikey: key, 'content-type': 'application/json', accept: 'application/json' };
  if (/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) headers.Authorization = 'Bearer ' + key;
  return { origin, headers };
}

export async function ensureApplicationPushSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS operator_application_push_cursor (id INTEGER PRIMARY KEY CHECK (id=1), checked_until TEXT NOT NULL, last_error TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL)`).run();
}

export async function runOnlineApplicationPushWatch(env, { now = Date.now(), transport = fetch, send = sendOperatorPush } = {}) {
  if (String(env?.OPERATOR_APPLICATION_PUSH_ENABLED ?? 'true').toLowerCase() === 'false') return { skipped: 'disabled' };
  if (!env?.DB || !operatorPushReady(env)) return { skipped: 'not-ready' };
  const source = supabaseSource(env);
  if (!source) return { skipped: 'source-unavailable' };
  await ensureApplicationPushSchema(env.DB);
  const until = new Date(now).toISOString();
  const cursor = await env.DB.prepare('SELECT checked_until FROM operator_application_push_cursor WHERE id=1').first().catch(() => null);
  if (!cursor?.checked_until) {
    await env.DB.prepare(`INSERT INTO operator_application_push_cursor (id,checked_until,last_error,updated_at) VALUES (1,?,'',?) ON CONFLICT(id) DO UPDATE SET checked_until=excluded.checked_until,updated_at=excluded.updated_at`).bind(until, until).run();
    return { initialized: true };
  }
  const since = cursor.checked_until;
  let rows;
  try {
    const res = await transport(`${source.origin}/rest/v1/rpc/ekodi_operator_online_applications`, { method: 'POST', headers: source.headers, body: JSON.stringify({ p_since: since, p_until: until }) });
    if (!res.ok) throw new Error(`rpc_${res.status}`);
    rows = await res.json();
  } catch (error) {
    // 실패하면 기준 시각을 옮기지 않는다 → 다음 주기에 같은 구간을 다시 본다(놓치지 않음).
    await env.DB.prepare('UPDATE operator_application_push_cursor SET last_error=?,updated_at=? WHERE id=1').bind(String(error?.message || error).slice(0, 120), until).run().catch(() => {});
    return { ok: false, error: String(error?.message || error) };
  }
  const push = buildApplicationPush(rows);
  let sent = 0;
  if (push) { const r = await send(env, push); sent = r?.sent || 0; }
  await env.DB.prepare(`UPDATE operator_application_push_cursor SET checked_until=?,last_error='',updated_at=? WHERE id=1`).bind(until, until).run();
  return { ok: true, kinds: Array.isArray(rows) ? rows.length : 0, notified: push ? 1 : 0, sent };
}
