// DEVOTION-SHORTS-WEEK-001 (2026-12-30 소유자 지시): 매일묵상 쇼츠의 앞으로 일주일 게시 예정 목록.
// 공통본문과 묵상 원고에서 그때그때 계산하므로 원고를 고치면 목록도 바뀐다. 관리자가 수정·보류·삭제한 날만 콘텐츠 원장에 저장한다.
// 저장한 날은 쇼츠 공장 영상과 같은 shortsKey를 쓰므로, 그날 영상이 만들어지면 새로 등록하지 않고 그 줄에 붙는다(owned-tenant-autopost-loop.js).
import { resolveDevotion, seoulToday } from './devotional-activities.js';
import { resolveCommonScripture } from './common-scripture-registry.js';

export const DEVOTION_PLAN_DAYS = 7;
const SITES = Object.freeze({
  'ekodi-church': { name: '에코디교회', link: 'https://ekodi.kr/ekodichurch/', tag: '#에코디교회' },
  ekodimission: { name: '에코디선교회', link: 'https://ekodi.kr/ekodimission/', tag: '#에코디선교회' },
});
export const devotionPlanSite = (subject = {}) => (subject.type === 'tenant' && Object.hasOwn(SITES, subject.key) ? SITES[subject.key] : null);
export const devotionShortsKey = (site, date) => `${site}-devotion-${date}`;
export const shortsKeyDate = (key) => (/(\d{4}-\d{2}-\d{2})$/.exec(String(key || '')) || [])[1] || '';
export function planDates(now = new Date()) {
  const start = Date.parse(`${seoulToday(now)}T00:00:00Z`);
  return Array.from({ length: DEVOTION_PLAN_DAYS + 1 }, (_, i) => new Date(start + i * 86400000).toISOString().slice(0, 10)); // 오늘 + 앞으로 7일
}

// 한 날짜의 예정 내용. 공통본문이 없으면 scripture:false.
export function devotionPlanEntry(siteKey, date, override = null) {
  const site = SITES[siteKey], scripture = resolveCommonScripture(date), devotion = resolveDevotion(date);
  if (!site || !scripture.found || !devotion.found) return { date, scripture: false };
  const written = Boolean(override) || devotion.activitySource === 'curated', a = override || devotion.activities;
  const tail = ` | ${scripture.passage} | 에코디 매일묵상 | ${date.slice(2).replaceAll('-', '')}`;
  const theme = written ? a.theme : scripture.title || a.theme;
  return { date, scripture: true, written, passage: scripture.passage, title: theme.slice(0, 95 - tail.length) + tail, linkUrl: `https://ekodi.kr/bible/devotion/${date}`,
    caption: `${a.keyLine}\n\n[마음에 묻기] ${a.questions?.[0]?.text || ''}\n[함께 드리는 기도] ${a.prayer}\n\n${site.name} ${site.link}\n\n공통본문을 바탕으로 AI 도움을 받아 만든 묵상 자료입니다. 낭독: 에코디 AI 음성(목사님의 목소리가 아닙니다).\n#에코디매일묵상 #매일묵상 #말씀묵상 ${site.tag} #Shorts\n\n오늘의 묵상 전체 보기`.slice(0, 1900) };
}

async function overrides(db, dates) {
  const rows = await db.prepare(`SELECT date,activities_json FROM devotion_activity_overrides WHERE status='published' AND date>=? AND date<=?`).bind(dates[0], dates.at(-1)).all().catch(() => ({ results: [] }));
  return new Map((rows.results || []).map((row) => { try { return [row.date, JSON.parse(row.activities_json)]; } catch { return [row.date, null]; } }));
}
async function takenDates(db, subject, dates) {
  const rows = await db.prepare(`SELECT content_json FROM marketing_content_items WHERE subject_type=? AND subject_key=? AND content_json LIKE ?`).bind(subject.type, subject.key, `%"shortsKey":"${devotionShortsKey(subject.key, '')}%`).all();
  const known = new Set(dates);
  return new Set((rows.results || []).map((row) => { try { return shortsKeyDate(JSON.parse(row.content_json).shortsKey); } catch { return ''; } }).filter((date) => known.has(date)));
}
// 아직 원장에 없는 날만 돌려준다(이미 저장·게시됐거나 삭제한 날은 빠진다).
export async function listDevotionPlan(db, subject, now = new Date()) {
  if (!devotionPlanSite(subject)) return [];
  const dates = planDates(now), [taken, edited] = await Promise.all([takenDates(db, subject, dates), overrides(db, dates)]);
  return dates.filter((date) => !taken.has(date)).map((date) => devotionPlanEntry(subject.key, date, edited.get(date) || null));
}
// 예정한 날을 고치거나 지우기 직전에 원장에 한 줄 만든다. 이미 있으면 그 줄의 번호를 돌려준다.
export async function materializeDevotionPlan(db, subject, date, now = new Date()) {
  if (!devotionPlanSite(subject) || !planDates(now).includes(date)) return null;
  const entry = devotionPlanEntry(subject.key, date, (await overrides(db, [date])).get(date) || null);
  if (!entry.scripture) return null;
  const key = devotionShortsKey(subject.key, date), like = `%"shortsKey":"${key}"%`, at = now.toISOString();
  await db.prepare(`INSERT INTO marketing_content_items(subject_type,subject_key,title,content_type,caption,asset_url,link_url,content_json,source,approval_state,created_by,created_at,updated_at)
    SELECT ?,?,?,'short_video',?,'',?,?,'ai','auto_approved','ekodi-shorts-factory',?,? WHERE NOT EXISTS (SELECT 1 FROM marketing_content_items WHERE subject_type=? AND subject_key=? AND content_json LIKE ?)`)
    .bind(subject.type, subject.key, entry.title, entry.caption, entry.linkUrl, JSON.stringify({ autopostEligible: true, planned: true, shortsKey: key, providers: ['youtube'], privacyStatus: 'public', generator: 'ekodi-shorts-factory' }), at, at, subject.type, subject.key, like).run();
  const row = await db.prepare('SELECT id FROM marketing_content_items WHERE subject_type=? AND subject_key=? AND content_json LIKE ? LIMIT 1').bind(subject.type, subject.key, like).first();
  return row ? Number(row.id) : null;
}
