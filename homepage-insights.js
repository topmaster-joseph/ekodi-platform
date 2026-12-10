// HOMEPAGE-INSIGHTS-20261211 (최고관리자 승인 2026-12-11)
// 홈페이지 구독의 주간 보고 + 반응 학습.
// - 매주 월요일 09시(KST) 한 번, 지난 7일 집계(homepage_insights RPC, 개인정보 없음)를 받아
//   지난주 기록(D1)과 비교한 추세와, 규칙 기반 개선 제안을 최고관리자 휴대폰으로 보낸다.
// - 주간 기록은 D1 homepage_insight_weeks 에 쌓여 다음 주 비교·제안의 근거가 된다(학습).
// - 제안은 "제안"까지다. 요금·결제·권한 변경은 하지 않으며, 화면 문구 개선은 사이트 AI 절차를 따른다.

const SEGMENT_LABEL = Object.freeze({ personal: '개인', business: '매장·기업', institution: '기관·학교', church: '교회', community: '단체', organization: '조직', event: '행사' });

export function homepageWeekKey(now = Date.now()) {
  const kst = new Date(Number(now) + 9 * 3600 * 1000);
  const day = (kst.getUTCDay() + 6) % 7; // 월=0
  const monday = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() - day));
  return monday.toISOString().slice(0, 10);
}

/** 월요일 09:00~09:59 KST 에만 보낸다. */
export function isHomepageReportHour(now = Date.now()) {
  const kst = new Date(Number(now) + 9 * 3600 * 1000);
  return kst.getUTCDay() === 1 && kst.getUTCHours() === 9;
}

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
function delta(cur, prev) {
  if (prev == null) return '';
  const d = n(cur) - n(prev);
  return d === 0 ? ' (지난주와 같음)' : ` (지난주보다 ${d > 0 ? '+' : ''}${d})`;
}

/** 집계 + 지난주 기록 → 보고 문장과 개선 제안(결정적 규칙). */
export function buildHomepageInsights(cur = {}, prev = null) {
  const requests = n(cur.requests), subscribe = n(cur.subscribe), consult = n(cur.consult);
  const segs = Object.entries(cur.by_segment || {}).sort((a, b) => n(b[1]) - n(a[1]));
  const lines = [
    `신청 ${requests}건${delta(requests, prev?.requests)} · 바로 구독 ${subscribe} · 상담 ${consult}`,
    `새로 공개 ${n(cur.published_new)}곳 · 공개 대기 ${n(cur.waiting_publish)}곳 · 운영 중 ${n(cur.published_total)}곳`,
  ];
  if (segs.length) lines.push(`많이 찾은 유형: ${segs.slice(0, 3).map(([k, v]) => `${SEGMENT_LABEL[k] || k} ${v}`).join(', ')}`);

  const actions = [];
  if (n(cur.waiting_publish) > 0) actions.push({ id: 'publish-waiting', owner: 'operator', text: `공개 대기 ${n(cur.waiting_publish)}곳 — 입금 확인 후 공개해 주세요` });
  if (requests === 0) actions.push({ id: 'no-requests', owner: 'site-ai', text: '이번 주 신청 0건 — 소셜 자동게시에 홈페이지 구독 소개를 넣는 것을 제안합니다' });
  if (requests >= 3 && subscribe / requests < 0.3) actions.push({ id: 'low-subscribe', owner: 'site-ai', text: '상담이 대부분입니다 — 신청 화면의 "바로 구독" 안내를 더 앞에 두는 문구 개선을 제안합니다' });
  if (n(cur.sites_without_photo) > 0) actions.push({ id: 'photo-nudge', owner: 'operator', text: `실제 사진이 없는 공개 사이트 ${n(cur.sites_without_photo)}곳 — 고객에게 사진 올리기를 안내해 주세요` });
  if (segs.length && n(segs[0][1]) >= 2) actions.push({ id: 'top-segment', owner: 'site-ai', text: `${SEGMENT_LABEL[segs[0][0]] || segs[0][0]} 유형 문의가 가장 많습니다 — 해당 유형 사례·사진 보강을 우선합니다` });
  if (prev && n(prev.requests) >= 3 && requests < n(prev.requests) / 2) actions.push({ id: 'drop', owner: 'operator', text: '신청이 지난주의 절반 아래로 줄었습니다 — 이벤트·홍보 점검이 필요합니다' });
  if (Number.isFinite(Number(cur.median_hours_to_publish)) && Number(cur.median_hours_to_publish) > 72) actions.push({ id: 'slow-publish', owner: 'operator', text: `신청→공개 중간값 ${cur.median_hours_to_publish}시간 — 3일 안 공개를 목표로 합니다` });

  return Object.freeze({ lines: Object.freeze(lines), actions: Object.freeze(actions.slice(0, 4)) });
}

export async function runHomepageWeeklyReport(env = {}, { now = Date.now(), transport = fetch, notify, force = false } = {}) {
  if (typeof notify !== 'function') return { ok: false, code: 'NOTIFY_UNAVAILABLE' };
  if (String(env.HOMEPAGE_WEEKLY_REPORT_ENABLED ?? 'true').toLowerCase() === 'false') return { ok: true, skipped: 'disabled' };
  if (!force && !isHomepageReportHour(now)) return { ok: true, skipped: 'not-report-hour' };
  const base = env.MY_SUPABASE_URL, key = env.MY_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key || !env.DB?.prepare) return { ok: false, code: 'NOT_CONFIGURED' };
  const week = homepageWeekKey(now);
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS homepage_insight_weeks (week TEXT PRIMARY KEY, metrics TEXT NOT NULL, actions TEXT NOT NULL, reported_at TEXT NOT NULL)').run();
  const done = await env.DB.prepare('SELECT week FROM homepage_insight_weeks WHERE week = ?').bind(week).first();
  if (done && !force) return { ok: true, skipped: 'already-reported', week };
  const response = await transport(`${base}/rest/v1/rpc/homepage_insights`, {
    method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ p_days: 7 }), cache: 'no-store',
  });
  if (!response.ok) return { ok: false, code: `INSIGHTS_HTTP_${response.status}` };
  const cur = await response.json().catch(() => null);
  if (!cur || typeof cur !== 'object') return { ok: false, code: 'INSIGHTS_INVALID' };
  const prevRow = await env.DB.prepare('SELECT metrics FROM homepage_insight_weeks WHERE week < ? ORDER BY week DESC LIMIT 1').bind(week).first();
  let prev = null;
  try { prev = prevRow?.metrics ? JSON.parse(prevRow.metrics) : null; } catch { prev = null; }
  const insight = buildHomepageInsights(cur, prev);
  const sent = await notify(env, {
    subject: `홈페이지 구독 주간 보고 (${week} 주)`,
    lines: [...insight.lines, ...insight.actions.map((a) => `제안: ${a.text}`)],
    link: 'https://ekodi.kr/homepage/admin',
  });
  if (!sent?.ok) return { ok: false, code: sent?.code || 'NOTIFY_FAILED' };
  await env.DB.prepare('INSERT OR REPLACE INTO homepage_insight_weeks (week, metrics, actions, reported_at) VALUES (?, ?, ?, ?)')
    .bind(week, JSON.stringify(cur), JSON.stringify(insight.actions), new Date(Number(now)).toISOString()).run();
  return { ok: true, week, actions: insight.actions.length };
}
