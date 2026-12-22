// 사이트 주간 소식지 (SITE-NEWSLETTER-WEEKLY-001, 2026-12-19 회장 지시)
//
// 모든 사이트의 「사이트관리 → 소식지 관리」는 같은 구조다:
//   1) 매주 월요일 오전 9시(KST) 사이트 AI가 지난주 소식을 모아 초안을 만든다(검토 대기).
//   2) 사이트 관리자가 목록에서 검토·수정하고 「공개」 또는 「보류」를 정한다.
//   3) 공개한 호는 「구독자에게 발송」으로 그 사이트 소식지 구독자에게 메일로 보낸다.
// 사이트마다 다른 것은 어조와 모으는 출처(맞춤형)뿐이다. 상인회는 상인회 공지·일정과
// 공식기관 공고(지원사업·자금·교육·판로·지역·안전)를, 교회·선교회는 그 사이트에 공개한 소식 기록을 모은다.
// 사이트 AI는 출처에 있는 제목·기관·날짜·링크만 옮긴다(지어내지 않는다). 모은 소식이 없으면 자동 초안을 만들지 않는다.
import { NEWSLETTER_SITES as SITES } from './ekodi-newsletter-module.js';

export const WEEKLY_MODULE_VERSION = 'site-newsletter-weekly-1';
// Cloudflare cron 의 요일 숫자는 1=일요일이다(일반 cron 과 다름). 헷갈리지 않게 이름(MON)으로 적는다.
export const WEEKLY_CRON = '0 0 * * MON'; // 월요일 00:00 UTC = 월요일 09:00 KST
export const WEEKLY_SCHEDULE_LABEL = '매주 월요일 오전 9시';
const DAY = 86400000;
const KST = 9 * 3600 * 1000;
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

// 주간 호수(KST 월~일). current=false: 지난주(월요일 자동 초안), current=true: 이번 주(관리자가 지금 만들 때).
export function weekPeriod(date = new Date(), { current = false } = {}) {
  const kst = new Date(new Date(date).getTime() + KST);
  const dow = (kst.getUTCDay() + 6) % 7; // 0=월요일
  const monday = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) - dow * DAY - (current ? 0 : 7 * DAY);
  const start = new Date(monday); const end = new Date(monday + 6 * DAY);
  const sameMonth = start.getUTCMonth() === end.getUTCMonth();
  const label = `${start.getUTCFullYear()}년 ${start.getUTCMonth() + 1}월 ${start.getUTCDate()}일~${sameMonth ? '' : `${end.getUTCMonth() + 1}월 `}${end.getUTCDate()}일 주간`;
  return {
    from: ymd(start), to: ymd(end), label,
    short: `${start.getUTCMonth() + 1}.${start.getUTCDate()}~${end.getUTCMonth() + 1}.${end.getUTCDate()}`,
    startMs: monday - KST, endMs: monday + 7 * DAY - KST,
  };
}

// 사이트별 맞춤 출처. origins 는 앞에서부터 차례로 시도한다(같은 자료를 내는 공개 주소).
export const SITE_SOURCES = Object.freeze({
  cgma: Object.freeze({
    origins: Object.freeze(['https://cheonggye-market.pages.dev', 'https://cgma.or.kr', 'https://ekodi.kr/cgma']),
    notices: '/api/notices',
    schedule: '/api/schedule',
    news: Object.freeze([['support', '지원사업'], ['finance', '자금·대출'], ['education', '교육·컨설팅'], ['sales', '판로·마케팅'], ['event', '상권행사'], ['local', '무안·지역'], ['university', '목포대소식'], ['safety', '안전·환경']]),
    sections: Object.freeze([
      ['지원사업 · 자금', ['support', 'finance']],
      ['교육 · 판로', ['education', 'sales']],
      ['지역 · 행사', ['event', 'local', 'university']],
      ['안전 · 환경', ['safety']],
    ]),
  }),
});
export function hasSiteSources(site) { return Object.hasOwn(SITE_SOURCES, site); }

const PER_SECTION = 6;
const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const httpsUrl = v => { try { const u = new URL(String(v || '')); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
const normTitle = t => clip(t, 200).replace(/[\s·・|()[\]「」『』"'.,-]/g, '').toLowerCase();
// D1 의 created_at('YYYY-MM-DD HH:MM:SS')은 UTC, RSS 날짜는 RFC 형식.
function timeOf(v) {
  const s = String(v || '').trim(); if (!s) return NaN;
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(s) ? `${s.replace(' ', 'T')}Z` : s;
  return new Date(iso).getTime();
}
const mdOf = ms => { const d = new Date(ms + KST); return `${d.getUTCMonth() + 1}.${d.getUTCDate()}`; };

// 출처 한 줄: 「• 제목 (기관 · 12.14) | https://…」 — 공개 화면은 「원문」 링크로, 메일은 다음 줄 주소로 보인다.
export function sourceLine({ title, source = '', date = '', url = '' }) {
  const meta = [clip(source, 40), date].filter(Boolean).join(' · ');
  const link = httpsUrl(url);
  return `• ${clip(title, 160)}${meta ? ` (${meta})` : ''}${link ? ` | ${link}` : ''}`;
}

// 공개 출처를 모은다. fetcher 는 Workers fetch(테스트에서는 가짜). 출처가 하나도 닿지 않으면 null.
export async function collectSiteSources({ site, period, fetcher = fetch, timeoutMs = 8000 }) {
  const cfg = SITE_SOURCES[site]; if (!cfg) return null;
  const get = async (path) => {
    for (const origin of cfg.origins) {
      try {
        const init = { headers: { accept: 'application/json' }, cache: 'no-store' };
        if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) init.signal = AbortSignal.timeout(timeoutMs);
        const r = await fetcher(origin + path, init);
        if (!r?.ok) continue;
        const d = await r.json().catch(() => null);
        if (d && typeof d === 'object') return d;
      } catch { /* 다음 주소로 */ }
    }
    return null;
  };
  const month = period.to.slice(0, 7);
  const nextMonthDate = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1));
  const nextMonth = `${nextMonthDate.getUTCFullYear()}-${pad(nextMonthDate.getUTCMonth() + 1)}`;
  const [notices, sched, schedNext, ...news] = await Promise.all([
    get(cfg.notices), get(`${cfg.schedule}?month=${month}`), get(`${cfg.schedule}?month=${nextMonth}`),
    ...cfg.news.map(([type]) => get(`/api/news?type=${type}`)),
  ]);
  const reached = [notices, sched, ...news].filter(Boolean).length;
  if (!reached) return null;
  return {
    notices: Array.isArray(notices?.items) ? notices.items : [],
    schedule: [...(Array.isArray(sched?.items) ? sched.items : []), ...(Array.isArray(schedNext?.items) ? schedNext.items : [])],
    news: Object.fromEntries(cfg.news.map(([type], i) => [type, Array.isArray(news[i]?.items) ? news[i].items : []])),
    reached, total: 2 + cfg.news.length,
  };
}

// 출처 → 섹션(제목 + 줄). 그 주(월~일)에 올라온 것만, 같은 제목은 한 번만.
export function sourceSections({ site, period, sources, now = new Date() }) {
  const cfg = SITE_SOURCES[site]; if (!cfg || !sources) return [];
  const seen = new Set(); const out = [];
  const fresh = (title) => { const k = normTitle(title); if (!k || seen.has(k)) return false; seen.add(k); return true; };
  const inWeek = ms => Number.isFinite(ms) && ms >= period.startMs && ms < period.endMs;
  const notices = (sources.notices || []).map(n => ({ ...n, ms: timeOf(n.created_at || n.createdAt) })).filter(n => inWeek(n.ms) && n.title)
    .sort((a, b) => b.ms - a.ms).filter(n => fresh(n.title)).slice(0, PER_SECTION)
    .map(n => sourceLine({ title: n.title, source: n.category ? `상인회 ${n.category}` : '상인회 공지', date: mdOf(n.ms), url: n.id ? `https://cgma.or.kr/notices/${encodeURIComponent(n.id)}` : '' }));
  if (notices.length) out.push({ label: '상인회 소식', lines: notices });
  const today = ymd(new Date(new Date(now).getTime() + KST));
  const until = ymd(new Date(new Date(now).getTime() + KST + 14 * DAY));
  const upcoming = (sources.schedule || []).filter(e => e?.title && String(e.startDate || '') >= today && String(e.startDate || '') <= until)
    .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)) || String(a.startTime || '').localeCompare(String(b.startTime || '')))
    .filter(e => fresh(`${e.title}${e.startDate}`)).slice(0, PER_SECTION)
    .map(e => { const [, m, d] = String(e.startDate).split('-'); return sourceLine({ title: e.title, source: [e.category, e.startTime, e.place].filter(Boolean).join(' '), date: `${Number(m)}.${Number(d)}`, url: e.link }); });
  if (upcoming.length) out.push({ label: '다가오는 일정 (2주)', lines: upcoming });
  for (const [label, types] of cfg.sections) {
    const lines = types.flatMap(type => (sources.news?.[type] || []).map(n => ({ ...n, ms: timeOf(n.publishedAt) })))
      .filter(n => inWeek(n.ms) && n.title).sort((a, b) => b.ms - a.ms)
      .filter(n => fresh(n.title)).slice(0, PER_SECTION)
      .map(n => sourceLine({ title: n.title, source: n.source, date: mdOf(n.ms), url: n.url }));
    if (lines.length) out.push({ label, lines });
  }
  return out;
}

const bullet = i => `• ${i.eventDate ? `${i.eventDate.slice(5).replace('-', '.')} ` : ''}${i.title}${i.summary ? ` — ${i.summary}` : ''}`;

// 주간 초안 한 호. items: 사이트 소식 기록(교회·선교회 등), sources: 사이트 맞춤 출처(상인회 등).
export function composeWeeklyNewsletter({ site, period, items = [], sources = null, now = new Date() }) {
  const s = SITES[site]; if (!s) throw new Error('unknown_site');
  const weekly = s.weekly || {};
  const mine = items.filter(i => i.visibility === 'public' && i.status !== 'archived' && s.orgs.includes(i.org) && i.eventDate >= period.from && i.eventDate <= period.to)
    .sort((a, b) => String(a.eventDate).localeCompare(String(b.eventDate)));
  const recordGroups = [mine.filter(i => i.kind === 'news' || i.kind === 'activity'), mine.filter(i => i.kind === 'history'), mine.filter(i => i.kind === 'prayer')];
  const sections = [
    ...s.ai.sections.map((label, n) => ({ label, lines: recordGroups[n].map(bullet) })).filter(x => x.lines.length),
    ...sourceSections({ site, period, sources, now }),
  ];
  const count = sections.reduce((n, x) => n + x.lines.length, 0);
  const intro = weekly.intro || `${s.name}의 지난 한 주 소식을 모았습니다.`;
  const lines = [intro, ''];
  for (const x of sections) lines.push(`## ${x.label}`, ...x.lines, '');
  if (!count) lines.push(`• [확인필요: 이번 주에 모인 소식이 없습니다. ${s.ai.need.join(' · ')}]`, '');
  if (count && sources) lines.push('※ 공고 내용과 마감일은 각 기관 원문에서 꼭 확인해 주세요.', '');
  lines.push(s.ai.closing);
  const heads = sections.flatMap(x => x.lines).slice(0, 3).map(l => l.replace(/^• /, '').replace(/ \| https:\/\/\S+$/, '').replace(/ \([^)]*\)$/, ''));
  return {
    title: `${weekly.title || `${s.name} 주간 소식`} (${period.short})`,
    summary: count ? clip(heads.join(' · '), 300) : `${s.name}의 ${period.label} 소식입니다.`,
    body: lines.join('\n'),
    photos: [...new Set(mine.flatMap(i => i.photos || []))].slice(0, 12),
    itemCount: count,
    needsReview: !count,
  };
}

// 메일 본문(일반 텍스트): 공개 화면 링크 + 본문 + 수신거부. 「| 주소」는 다음 줄로 내린다.
export function newsletterMailBody(n, recipient, { origin = 'https://ekodi.kr', issueUrl = '', unsubscribePath = '/sosik/unsubscribe' } = {}) {
  const s = SITES[n.site];
  const body = String(n.body || '').split('\n').map(line => {
    const m = / \| (https:\/\/\S+)$/.exec(line);
    return m ? `${line.slice(0, m.index)}\n  ${m[1]}` : line.replace(/^## /, '■ ');
  }).join('\n');
  const greeting = recipient?.name ? `${recipient.name} 님께\n\n` : '';
  const unsub = recipient?.unsubToken ? `${origin}${unsubscribePath}?t=${encodeURIComponent(recipient.unsubToken)}` : '';
  return `${greeting}${n.title}\n${issueUrl ? `웹에서 보기: ${issueUrl}\n` : ''}\n${body}\n\n이 메일은 ${s?.name || ''} 소식지 받기에 동의하신 분께 보내드립니다.${unsub ? `\n더 받지 않으시려면: ${unsub}` : ''}`;
}
