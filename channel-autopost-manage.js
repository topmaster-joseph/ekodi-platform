// SITE-AUTOPOST-MANAGE-001 (2026-12-26 소유자 지시): 사이트별 자동게시는 에코디가 미리 설정해 두고,
// 각 사이트 「사이트관리 › 채널관리 › 자동게시」에서 검토·수정·삭제한다.
//  - 저장한 정책이 없으면 아래 사이트별 기본값을 쓴다(기본값 자체는 저장하지 않으므로 「기본값으로 되돌리기」는 저장분 삭제).
//  - 자율 게시 기본값은 소유자가 자동 업로드를 지시한 직영 사이트(교회·선교회·상인회)뿐이다. 나머지는 검토 후 게시.
//  - 콘텐츠 삭제는 게시 대기 작업을 멈추고 다시 만들어지지 않게 표시한다. 이미 올라간 외부 게시물은 지우지 않는다.
import { shortsKeyDate } from './channel-devotion-plan.js';
import { seoulToday } from './devotional-activities.js';

const window_ = (start, end) => Object.freeze({ timezone: 'Asia/Seoul', start, end });
const plan = (mode, maxDailyPosts, quietHours, note) => Object.freeze({ mode, maxDailyPosts, allowedProviders: Object.freeze([]), quietHours, note });
const REVIEW = plan('review', 3, window_('09:00', '21:00'), '검토 후 게시');
export const SITE_AUTOPOST_DEFAULTS = Object.freeze({
  'ekodi-church': plan('autonomous', 3, window_('07:00', '21:00'), '매일 오늘의 말씀 쇼츠 · 라이브 뒤 핵심 쇼츠(최대 30초)'),
  ekodimission: plan('autonomous', 3, window_('09:00', '21:00'), '매일 공동체·토요모임 쇼츠'),
  cgma: plan('autonomous', 3, window_('10:00', '20:00'), '행사 안내·라이브방송 쇼츠'),
  'ekodi-biz': REVIEW, jadam: REVIEW, pizzamaru: REVIEW, yogurt: REVIEW, bbqcg: REVIEW,
  mnubiz: REVIEW, cgmurrc: REVIEW, mokdaehumun: REVIEW, 'mokpo-presbytery': REVIEW, hammu: REVIEW, jubilee: REVIEW, open: REVIEW,
});
export function siteAutopostDefault(subject = {}) {
  const key = String(subject?.key || '');
  return subject?.type === 'tenant' && Object.hasOwn(SITE_AUTOPOST_DEFAULTS, key) ? SITE_AUTOPOST_DEFAULTS[key] : null;
}
// marketing_publish_policies 한 줄과 같은 모양.
export function defaultPolicyRow(subject) {
  const d = siteAutopostDefault(subject);
  return d ? { mode: d.mode, max_daily_posts: d.maxDailyPosts, allowed_providers_json: JSON.stringify(d.allowedProviders), quiet_hours_json: JSON.stringify(d.quietHours), source: 'default' }
    : { mode: 'review', max_daily_posts: 5, allowed_providers_json: '[]', quiet_hours_json: '{}', source: 'default' };
}

const OPEN_JOB = ['scheduled', 'queued', 'retrying', 'credentials_required', 'failed'];
export const CONTENT_HOLD = 'CONTENT_HOLD';
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const parse = (v) => { try { return JSON.parse(v || '{}') || {}; } catch { return {}; } };
const fail = (error, status) => ({ status, body: { error } });

// 날짜가 지나 더는 올라가지 않을 쇼츠는 대기 목록에 쌓아 두지 않는다(게시 루프의 기준과 같다: 자동승인은 그날만, 나머지는 3일).
const staleShort = (row, data, now) => {
  if (!data.shortsKey || ['published', 'publishing'].includes(row.job_status)) return false;
  const date = data.liveHighlight === true ? '' : shortsKeyDate(data.shortsKey), today = seoulToday(now);
  if (date && date >= today) return false;
  if (date && row.approval_state === 'auto_approved') return true;
  return now.getTime() - Date.parse(row.created_at) > 3 * 86400000;
};
export async function listAutopostContents(db, subject, now = new Date()) {
  const rows = await db.prepare(`SELECT c.id,c.title,c.content_type,c.caption,c.asset_url,c.link_url,c.content_json,c.source,c.approval_state,c.created_at,c.updated_at,
    j.status AS job_status,j.scheduled_at,j.published_at,j.external_post_url,j.last_error
    FROM marketing_content_items c LEFT JOIN marketing_publication_jobs j ON j.id=(SELECT id FROM marketing_publication_jobs WHERE content_id=c.id ORDER BY CASE status WHEN 'published' THEN 0 WHEN 'publishing' THEN 1 ELSE 2 END,id DESC LIMIT 1)
    WHERE c.subject_type=? AND c.subject_key=? AND c.approval_state!='rejected' ORDER BY c.created_at DESC,c.id DESC LIMIT 90`).bind(subject.type, subject.key).all();
  return (rows.results || []).map((r) => [r, parse(r.content_json)]).filter(([r, data]) => !staleShort(r, data, now)).map(([r, data]) => ({
    id: Number(r.id), title: r.title, contentType: r.content_type, caption: r.caption, assetUrl: r.asset_url, linkUrl: r.link_url, source: r.source,
    held: r.approval_state === 'draft', approved: r.approval_state === 'approved', automatic: data.autopostEligible === true, planned: data.planned === true, edited: data.edited === true, plannedDate: data.liveHighlight === true ? '' : shortsKeyDate(data.shortsKey), createdAt: r.created_at, updatedAt: r.updated_at,
    job: r.job_status ? { status: r.job_status, scheduledAt: r.scheduled_at, publishedAt: r.published_at, url: r.external_post_url, error: r.last_error } : null,
  }));
}

async function ownContent(db, subject, id) {
  const row = await db.prepare('SELECT id,title,caption,link_url,content_json,source,approval_state FROM marketing_content_items WHERE id=? AND subject_type=? AND subject_key=?').bind(id, subject.type, subject.key).first();
  if (!row || row.approval_state === 'rejected') return { error: fail('CONTENT_NOT_FOUND', 404) };
  const locked = await db.prepare("SELECT status FROM marketing_publication_jobs WHERE content_id=? AND status IN ('published','publishing') LIMIT 1").bind(id).first();
  if (locked) return { error: fail(locked.status === 'published' ? 'CONTENT_ALREADY_PUBLISHED' : 'CONTENT_PUBLISHING', 409) };
  return { row };
}
const stopJobs = (db, id, reason, now) => db.prepare(`UPDATE marketing_publication_jobs SET status='cancelled',last_error=?,updated_at=? WHERE content_id=? AND status IN (${OPEN_JOB.map((s) => `'${s}'`).join(',')})`).bind(reason, now, id);

export async function updateAutopostContent(db, subject, id, body, now = new Date().toISOString()) {
  if (!body || typeof body !== 'object') return fail('INVALID_JSON', 400);
  const { row, error } = await ownContent(db, subject, id); if (error) return error;
  const title = body.title === undefined ? row.title : clean(body.title, 100);
  const caption = body.caption === undefined ? row.caption : clean(body.caption, 4000);
  if (!title) return fail('TITLE_REQUIRED', 400);
  let link = row.link_url;
  if (body.linkUrl !== undefined) {
    link = clean(body.linkUrl, 2048);
    if (link) { try { if (new URL(link).protocol !== 'https:') return fail('LINK_HTTPS_REQUIRED', 400); } catch { return fail('LINK_HTTPS_REQUIRED', 400); } }
  }
  if (body.held !== undefined && typeof body.held !== 'boolean') return fail('INVALID_HELD', 400);
  const wasHeld = row.approval_state === 'draft';
  const held = body.held === undefined ? wasHeld : body.held;
  // 사람이 승인하면 approved(「검토 후 게시」 사이트도 이 상태면 게시된다), 승인 없이 고치기만 하면 원래 상태를 유지한다.
  const approval = held ? 'draft' : body.held === false ? 'approved' : row.approval_state;
  const writes = [db.prepare('UPDATE marketing_content_items SET title=?,caption=?,link_url=?,approval_state=?,updated_at=? WHERE id=?').bind(title, caption, link, approval, now, id)];
  // 예정한 날을 미리 고친 글은 그날 영상이 만들어져도 유지한다.
  const data = parse(row.content_json);
  if (data.planned === true && [body.title, body.caption, body.linkUrl].some((v) => v !== undefined)) writes.push(db.prepare('UPDATE marketing_content_items SET content_json=? WHERE id=?').bind(JSON.stringify({ ...data, edited: true }), id));
  if (held && !wasHeld) writes.push(stopJobs(db, id, CONTENT_HOLD, now));
  await db.batch(writes);
  return { status: 200, body: { ok: true, id, held, approvalState: approval } };
}

export async function deleteAutopostContent(db, subject, id, now = new Date().toISOString()) {
  const { row, error } = await ownContent(db, subject, id); if (error) return error;
  const data = { ...parse(row.content_json), autopostDisabled: true, deletedAt: now };
  await db.batch([
    db.prepare("UPDATE marketing_content_items SET approval_state='rejected',content_json=?,updated_at=? WHERE id=?").bind(JSON.stringify(data), now, id),
    stopJobs(db, id, 'CONTENT_DELETED', now),
  ]);
  return { status: 200, body: { ok: true, id, deleted: true } };
}
