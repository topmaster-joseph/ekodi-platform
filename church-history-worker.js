import { mergeChurchHistory, readRegisteredChurchEvents } from './church-history-events.js';
import { withFooterTraffic } from './footer-traffic-guarantee.js';
import { withEdgeTrafficShield } from './edge-traffic-shield.js';
import { HISTORY_SITES, historySession } from './site-history-access.js';
import { renderAdminHistory } from './site-history-admin-page.js';
export { renderAdminHistory };
const PUBLIC_PATH = '/ekodichurch/history';
// 선교회 연혁 자료(공개된 기록만). 선교회 연혁 페이지가 읽는다.
const MISSION_PUBLIC_API = '/api/mission/history';
const VALID_VERIFICATION = new Set(['documented', 'contextual', 'oral-history', 'needs-review']);
const VALID_VISIBILITY = new Set(['public', 'private']);

function clean(value, max = 12000) {
  return String(value ?? '').trim().slice(0, max);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function responseHtml(body, status = 200, method = 'GET') {
  const headers = new Headers({
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
  });
  return new Response(method === 'HEAD' ? null : body, { status, headers });
}

function responseJson(data, status = 200, method = 'GET') {
  return new Response(method === 'HEAD' ? null : JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

// 연혁 공통 표기: 연도별로 묶고, 확인된 월·일만 옆에 표시한 뒤 제목을 개조식으로 나열한다.
// 특정 기간 없이 매주 반복되는 일정: kind가 weekly/recurring이거나 화면 날짜표시에 '현재'까지 이어짐이 적힌 경우.
export function isRecurringHistory(entry = {}) {
  const label = clean(entry.date_label, 120);
  const kind = clean(entry.kind, 40);
  return !clean(entry.end_date, 20) && (kind === 'weekly' || kind === 'recurring' || /매주|(?:~|부터)\s*현재\s*$/.test(label));
}

export function historyDayLabel(entry = {}) {
  const label = clean(entry.date_label, 120);
  const start = clean(entry.start_date, 20);
  const end = clean(entry.end_date, 20);
  if (label === '현재') return '현재';
  if (isRecurringHistory(entry)) {
    const month = label.match(/\d{4}년\s*(\d{1,2})월/) || start.match(/^\d{4}-(\d{2})/);
    return month ? `${Number(month[1])}월 ~ 현재` : '~ 현재';
  }
  const since = /부터\s*$/.test(label) ? '~' : '';
  const day = label.match(/\d{4}년\s*(\d{1,2})월\s*(\d{1,2})일/);
  const month = label.match(/\d{4}년\s*(\d{1,2})월(?!\s*\d)/);
  const term = label.match(/\d{4}년\s*(\d)학기/);
  let text = '';
  if (day) text = `${pad2(day[1])}.${pad2(day[2])}`;
  else if (month) text = `${Number(month[1])}월`;
  else if (term) text = `${term[1]}학기`;
  else if (!label && /^\d{4}-\d{2}-\d{2}$/.test(start)) text = `${start.slice(5, 7)}.${start.slice(8, 10)}`;
  else if (!label && /^\d{4}-\d{2}$/.test(start)) text = `${Number(start.slice(5, 7))}월`;
  if (text && (day || !label) && /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && end > start) {
    text += '–' + (end.slice(0, 7) === start.slice(0, 7) ? end.slice(8, 10) : `${end.slice(5, 7)}.${end.slice(8, 10)}`);
  }
  return text ? text + since : '';
}

function historyYear(entry = {}) {
  const match = clean(entry.start_date, 20).match(/^(\d{4})/) || clean(entry.date_label, 120).match(/(\d{4})년/);
  return match ? match[1] : '';
}

export function groupHistoryByYear(entries = []) {
  const groups = new Map();
  const sorted = [...entries].sort((a, b) => clean(b.start_date).localeCompare(clean(a.start_date)) || Number(a.sort_order || 0) - Number(b.sort_order || 0));
  for (const entry of sorted) {
    const year = historyYear(entry) || '기타';
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year).push(entry);
  }
  // 연도 안에서도 월·일 내림차순(최신 → 과거)
  // 매주 반복 일정은 해당 연도 맨 위, 나머지는 월·일 내림차순
  // 「현재」로 이어지는 기록은 날짜가 있는 행사보다 위에 둔다.
  const current = entry => clean(entry.date_label, 120) === '현재';
  for (const list of groups.values()) list.sort((a, b) => Number(current(b)) - Number(current(a)) || Number(isRecurringHistory(b)) - Number(isRecurringHistory(a)) || clean(b.start_date).localeCompare(clean(a.start_date)) || Number(a.sort_order || 0) - Number(b.sort_order || 0));
  return [...groups.entries()];
}

function publicYearGroup([year, list]) {
  const items = list.map(entry => {
    const day = historyDayLabel(entry), link = historyLink(entry.link_url);
    const dayHtml = day ? `<time class="history-day">${escapeHtml(day)}</time>` : '<span class="history-day" aria-hidden="true"></span>';
    return `<li${isRecurringHistory(entry) ? ' class="history-recurring"' : ''}>${dayHtml}<span>${link ? `<a href="${escapeHtml(link)}">${escapeHtml(entry.title)}</a>` : escapeHtml(entry.title)}</span></li>`;
  }).join('');
  const anchor = /^\d{4}$/.test(year) ? ` id="history-${year}"` : '';
  return `<li class="history-year"${anchor}><div class="history-year-label"><time${/^\d{4}$/.test(year) ? ` datetime="${year}"` : ''}>${escapeHtml(year)}</time></div><ul class="history-items">${items}</ul></li>`;
}

export function renderPublicHistory(entries = []) {
  const cards = groupHistoryByYear(entries).map(publicYearGroup).join('');
  return `<!doctype html>
<html lang="ko" data-ekodi-character-context="church" data-ekodi-home-anchor="#top">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>연혁 · 지나온 길 · 에코디교회</title>
<meta name="description" content="교회의 이름이 생긴 날보다 먼저 시작된 만남과 섬김부터 오늘의 에코디교회까지 이어진 연혁입니다.">
<link rel="canonical" href="https://ekodi.kr/ekodichurch/history">
<link rel="stylesheet" href="/ekodichurch/styles.css">
<link rel="stylesheet" href="/ekodichurch/church-refresh.css">
<link rel="stylesheet" href="/ekodichurch/responsive.css">
<link rel="stylesheet" href="/ekodichurch/church-footer.css">
<link rel="stylesheet" href="/ekodichurch/church-homepage-layout.css">
<link rel="stylesheet" href="/ekodichurch/church-compact-navigation.css">
<link rel="stylesheet" href="/ekodichurch/church-account-header.css?v=20261227a">
<style>
:root{--ink:#15231d;--muted:#637068;--line:#dfe7e2;--paper:#f8faf8;--card:#fff;--green:#1f6a4b;--green-soft:#eaf4ee;--amber:#855b11;--amber-soft:#fff6df;--blue:#355d85;--blue-soft:#eef5fb;--radius:22px}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:linear-gradient(180deg,#f4f8f5 0,#fff 30%,#f7f8f4 100%);color:var(--ink);font-family:Pretendard,"Noto Sans KR",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;line-height:1.72}.shell{width:min(980px,calc(100% - 32px));margin:0 auto}.brand{text-decoration:none;color:var(--ink);font-weight:800;letter-spacing:-.03em}.back{text-decoration:none;color:var(--muted);font-size:14px;padding:9px 13px;border:1px solid var(--line);border-radius:999px;background:#fff}.history-hero{padding:72px 0 56px}.history-eyebrow{display:inline-flex;align-items:center;gap:8px;color:var(--green);font-size:13px;font-weight:800;letter-spacing:.04em;text-transform:uppercase}.history-eyebrow:before{content:"";width:28px;height:1px;background:currentColor}.history-hero h1{font-size:clamp(42px,8vw,76px);line-height:1.03;letter-spacing:-.065em;margin:18px 0 24px}.history-hero p{font-size:clamp(17px,2.5vw,21px);max-width:720px;margin:0;color:#3e4b44;letter-spacing:-.025em}.history-principle{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:30px 0 0}.history-principle div{padding:18px 19px;border:1px solid var(--line);border-radius:18px;background:rgba(255,255,255,.78)}.history-principle strong{display:block;font-size:13px;margin-bottom:4px}.history-principle span{font-size:13px;color:var(--muted)}.history-intro{padding:34px;border-radius:var(--radius);background:#173e2e;color:#f4fbf6;margin-bottom:60px;box-shadow:0 20px 55px rgba(23,62,46,.12)}.history-intro p{margin:0;font-size:18px;letter-spacing:-.02em}.history-intro p+p{margin-top:14px;color:#d6e7dd;font-size:15px}.section-head{display:flex;align-items:end;justify-content:space-between;gap:20px;margin:0 0 28px}.section-head h2{font-size:28px;letter-spacing:-.045em;margin:0}.section-head p{margin:0;color:var(--muted);font-size:14px}.timeline{position:relative;padding-bottom:30px}.history-item{display:grid;grid-template-columns:34px 1fr;gap:18px;position:relative}.history-rail{position:relative;display:flex;justify-content:center}.history-rail:after{content:"";position:absolute;top:16px;bottom:-16px;width:1px;background:var(--line)}.history-item:last-child .history-rail:after{display:none}.history-rail span{position:relative;z-index:1;width:13px;height:13px;margin-top:25px;border-radius:50%;background:#fff;border:3px solid #8aa596;box-shadow:0 0 0 5px #f7faf8}.history-item.featured .history-rail span{border-color:var(--green);background:var(--green)}.history-card{padding:22px 24px 25px;margin:0 0 19px;border:1px solid var(--line);border-radius:20px;background:rgba(255,255,255,.92);box-shadow:0 8px 28px rgba(24,45,34,.045)}.history-item.featured .history-card{border-color:#c9ddd1}.history-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:9px}.history-meta time{font-weight:800;font-size:14px}.era,.verification{display:inline-flex;border-radius:999px;padding:4px 9px;font-size:11px;font-weight:750}.era{background:#f0f3f1;color:#5b685f}.verification.verified{background:var(--green-soft);color:var(--green)}.verification.contextual{background:var(--blue-soft);color:var(--blue)}.verification.oral{background:#f4effa;color:#68448c}.verification.review{background:var(--amber-soft);color:var(--amber)}.history-card h2{font-size:22px;line-height:1.3;letter-spacing:-.04em;margin:0 0 10px}.summary{font-size:16px;margin:0;color:#34433b}.body-copy{font-size:14px;color:var(--muted);margin:12px 0 0;padding-top:12px;border-top:1px solid #eef1ef}.detail-row{display:flex;flex-wrap:wrap;gap:8px 15px;margin-top:15px;color:#758078;font-size:12px}.detail-row span:before{content:"·";margin-right:6px}.history-years{list-style:none;margin:0 0 30px;padding:0;border-top:1px solid var(--line)}.history-year{display:grid;grid-template-columns:minmax(90px,150px) minmax(0,1fr);gap:18px;align-items:baseline;padding:20px 0;border-bottom:1px solid var(--line);scroll-margin-top:24px}.history-year-label time{font-size:clamp(20px,3vw,28px);font-weight:850;color:var(--green);letter-spacing:-.03em}.history-items{list-style:none;margin:0;padding:0;display:grid;gap:7px}.history-items li{display:grid;grid-template-columns:6.6rem minmax(0,1fr);gap:10px;align-items:baseline;line-height:1.5}.history-items .history-day{font-variant-numeric:tabular-nums;font-weight:750;color:var(--green);font-size:14px;white-space:nowrap}.history-items li.history-recurring{grid-template-columns:auto minmax(0,1fr)}.history-items li.history-recurring .history-day{min-width:6.6rem}.history-items li>span:last-child{position:relative;padding-left:14px;font-size:16px;word-break:keep-all;overflow-wrap:anywhere}.history-items li>span:last-child:before{content:"·";position:absolute;left:0;font-weight:800;color:var(--muted)}.history-empty{padding:42px;text-align:center;border:1px dashed var(--line);border-radius:20px;color:var(--muted)}.history-note{margin:60px 0 28px;padding:28px 0;border-top:1px solid var(--line);color:var(--muted);font-size:13px}.footer strong{color:var(--ink)}@media(max-width:700px){.history-year{grid-template-columns:52px minmax(0,1fr);gap:10px;padding:16px 0}.history-year-label time{font-size:20px}.history-items li{grid-template-columns:4.9rem minmax(0,1fr);gap:7px}.history-items .history-day{font-size:13px}.history-items li>span:last-child{font-size:15px}.shell{width:min(100% - 22px,980px)}.topbar{padding-top:14px}.history-hero{padding:52px 4px 40px}.history-principle{grid-template-columns:1fr}.history-intro{padding:24px;margin-bottom:46px}.history-item{grid-template-columns:23px 1fr;gap:9px}.history-card{padding:19px 18px}.section-head{display:block}.section-head p{margin-top:6px}.detail-row{display:block}.detail-row span{display:block;margin-top:3px}}.ekodi-history-tabs{display:flex;gap:4px;width:max-content;max-width:100%;margin:6px 0 18px;padding:4px;border:1px solid var(--line);border-radius:999px;background:#fff;overflow-x:auto;scrollbar-width:none}.ekodi-history-tabs a{display:inline-flex;align-items:baseline;gap:6px;padding:8px 15px;border-radius:999px;color:var(--muted);text-decoration:none;font-size:14px;font-weight:650;white-space:nowrap}.ekodi-history-tabs a small{font-size:10px;letter-spacing:.12em;opacity:.75}.ekodi-history-tabs a[aria-current="page"]{background:var(--green);color:#fff}@media(max-width:700px){.ekodi-history-tabs a{padding:7px 11px;font-size:13px}.ekodi-history-tabs a small{display:none}}.history-title{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.church-history-shell .history-list-section{padding-top:20px}.church-history-shell .history-years{border-top:0}.history-items a{color:inherit;text-decoration:underline;text-decoration-color:#8fb5a1;text-decoration-thickness:1px;text-underline-offset:4px}.history-items a:hover,.history-items a:focus-visible{color:var(--green);text-decoration-color:currentColor}
</style>
</head>
<body data-ekodi-footer-mode="service" data-church-public-page="history">
  <header class="site-header church-devotion-header" id="top">
    <a class="brand" href="/ekodichurch/" aria-label="에코디교회 홈">
      <span class="brand-mark" aria-hidden="true">E</span>
      <span><strong>에코디교회</strong><small>EKODI CHURCH</small></span>
    </a>
    <button class="menu-button" aria-expanded="false" aria-controls="main-nav" aria-label="메뉴 열기"><span></span><span></span></button>
    <nav id="main-nav" aria-label="주요 메뉴">
      <a href="/ekodichurch/history" aria-current="page">연혁</a>
      <a href="/ekodichurch/notices/">공지사항</a>
      <a href="/ekodichurch/devotion/">매일묵상</a>
      <a href="/ekodichurch/#worship">예배·방송</a>
      <a href="/ekodichurch/schedule/">주요일정</a>
      <a href="/ekodichurch/#together">함께하기</a>
      <a class="shell-my" href="/ekodichurch/my/">마이페이지</a>
    </nav>
  </header>
<div class="shell church-history-shell">
  <main>
    <h1 class="history-title">연혁</h1>
    <section class="history-list-section" aria-label="연도별 기록">
      ${cards ? `<ol class="history-years">${cards}</ol>` : '<div class="history-empty">공개 승인된 기록을 준비하고 있습니다.</div>'}
    </section>
  </main>
  <p class="history-note">이 기록은 새로운 자료와 증언이 확인될 때 수정·보완됩니다. 서로 다른 창립·전환 기록은 의미가 확인될 때까지 각각 보존합니다.</p>
</div>
  <footer class="site-footer church-footer" data-ekodi-service-footer>
    <div class="church-footer-inner">
      <strong class="church-footer-brand">EKODI CHURCH</strong>
      <div class="church-footer-info" aria-label="에코디교회 운영 정보">
        <span>에코디교회 정찬균</span>
        <span>전남광주통합특별시 무안군 청계면 백련동1길 17-4, 1층</span>
        <span>고유번호 307-82-82097</span>
        <a href="mailto:ekodichurch@gmail.com">ekodichurch@gmail.com</a>
      </div>
      <nav class="church-footer-legal" aria-label="법적 고지">
        <a href="https://ekodi.kr/privacy">개인정보처리방침</a>
        <a href="https://ekodi.kr/terms">이용약관</a>
        <a href="mailto:ekodibiz@gmail.com">문의</a>
      </nav>
      <div class="church-footer-bottom"><span>© 2026 EKODI CHURCH</span><a href="#top">맨 위로 ↑</a></div>
    </div>
  </footer>
  <script src="/ekodichurch/devotion/devotion-page.js" defer></script>
  <script src="/ekodichurch/church-shell.js?v=20261227a" defer></script>
</body>
</html>`;
}

function roleLabel(role) {
  return ({ super_admin:'최고관리자', owner:'대표', tenant_admin:'사이트관리자', workspace_admin:'사이트관리자', client_admin:'사이트관리자', admin:'사이트관리자', senior_pastor:'담임목회자', pastor:'목회자', care_staff:'돌봄 담당', church_media:'미디어 담당', church_education:'교육 담당', church_mission:'선교·봉사 담당', staff:'운영 담당', viewer:'조회 담당' })[role] || '담당자';
}

function rowToEntry(row, includePrivate = false) {
  const entry = {
    id: row.id,
    startDate: row.start_date,
    endDate: row.end_date,
    dateLabel: row.date_label,
    era: row.era,
    organization: row.organization,
    relationType: row.relation_type,
    kind: row.kind,
    title: row.title,
    summary: row.summary,
    bodyText: row.body_text,
    place: row.place,
    peopleText: row.people_text,
    verificationStatus: row.verification_status,
    visibility: row.visibility,
    featured: Boolean(row.featured),
    sortOrder: Number(row.sort_order || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    linkUrl: row.link_url || '',
  };
  if (includePrivate) {
    entry.sourceTitle = row.source_title;
    entry.sourceType = row.source_type;
    entry.sourceRef = row.source_ref;
    entry.verificationNote = row.verification_note;
    entry.updatedBy = row.updated_by;
  }
  return entry;
}

// 연결 주소는 우리 사이트 경로 또는 https 주소만 받는다. ekodi.kr 주소는 경로로 줄여 적는다. 잘못된 주소는 null.
export function historyLink(value) {
  const text = clean(value, 500);
  if (!text) return '';
  try {
    const url = new URL(text, 'https://ekodi.kr');
    if (url.protocol !== 'https:' || url.username || url.password || (!text.startsWith('/') && !/^https:\/\//i.test(text))) return null;
    return url.origin === 'https://ekodi.kr' ? url.pathname + url.search + url.hash : url.href;
  } catch { return null; }
}
const entryError = entry => !entry.title ? '제목을 적어 주세요.'
  : entry.linkUrl === null ? '연결할 페이지 주소는 https:// 로 시작하는 주소로 적어 주세요.'
  : entry.startDate && !/^\d{4}-\d{2}-\d{2}$/.test(entry.startDate) ? '시작일을 확인해 주세요.'
  : entry.endDate && entry.endDate < entry.startDate ? '종료일이 시작일보다 빠릅니다.' : '';

function normalizeEntry(body = {}, existing = {}) {
  const verificationStatus = VALID_VERIFICATION.has(body.verificationStatus) ? body.verificationStatus : (existing.verificationStatus || 'needs-review');
  const visibility = VALID_VISIBILITY.has(body.visibility) ? body.visibility : (existing.visibility || 'private');
  return {
    startDate: clean(body.startDate ?? existing.startDate, 10),
    endDate: clean(body.endDate ?? existing.endDate, 10),
    dateLabel: clean(body.dateLabel ?? existing.dateLabel, 120),
    era: clean(body.era ?? existing.era, 160),
    organization: clean(body.organization ?? existing.organization, 300),
    relationType: clean(body.relationType ?? existing.relationType, 100),
    kind: clean(body.kind ?? existing.kind, 100) || 'milestone',
    title: clean(body.title ?? existing.title, 300),
    summary: clean(body.summary ?? existing.summary, 4000) || clean(body.title ?? existing.title, 300),
    linkUrl: historyLink(body.linkUrl ?? existing.linkUrl),
    bodyText: clean(body.bodyText ?? existing.bodyText, 20000),
    place: clean(body.place ?? existing.place, 500),
    peopleText: clean(body.peopleText ?? existing.peopleText, 1000),
    sourceTitle: clean(body.sourceTitle ?? existing.sourceTitle, 1000),
    sourceType: clean(body.sourceType ?? existing.sourceType, 100) || 'document',
    sourceRef: clean(body.sourceRef ?? existing.sourceRef, 1000),
    verificationStatus,
    verificationNote: clean(body.verificationNote ?? existing.verificationNote, 4000),
    visibility,
    featured: body.featured === undefined ? Boolean(existing.featured) : Boolean(body.featured),
    sortOrder: Number.isFinite(Number(body.sortOrder)) ? Math.trunc(Number(body.sortOrder)) : Number(existing.sortOrder || 0),
  };
}

async function audit(env, site, sessionData, entryId, action, detail = '') {
  await env.DB.prepare('INSERT INTO church_history_audit_logs (entry_id, actor_email, actor_user_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(clean(entryId, 160), clean(sessionData.email, 320), clean(sessionData.userId, 160), `${site.audit}.${action}`, clean(detail, 2000), new Date().toISOString()).run();
}

// 연결 주소·활동 짝·삭제 표시는 history_entry_meta에 둔다. 처음 등록분은 배포 때마다 다시 확인되므로,
// 지운 기록은 행을 없애지 않고 삭제 표시를 남겨야 되살아나지 않는다(필요하면 복구도 할 수 있다).
const SELECT = site => `SELECT e.*, COALESCE(m.link_url,'') AS link_url, COALESCE(m.activity_keys,'') AS activity_keys
  FROM ${site.table} e LEFT JOIN history_entry_meta m ON m.site='${site.key}' AND m.entry_id=e.id WHERE COALESCE(m.deleted_at,'')=''`;
const ORDER = ' ORDER BY e.sort_order ASC, e.start_date ASC, e.created_at ASC';
const saveMeta = (env, site, id, field, value) => env.DB.prepare(`INSERT INTO history_entry_meta (site,entry_id,${field}) VALUES (?,?,?)
  ON CONFLICT(site,entry_id) DO UPDATE SET ${field}=excluded.${field}`).bind(site.key, id, value);

async function listPublic(env, site) {
  const result = await env.DB.prepare(`${SELECT(site)} AND e.visibility='public'${ORDER}`).all();
  return result.results || [];
}

async function getEntry(env, site, id) {
  const row = await env.DB.prepare(`${SELECT(site)} AND e.id=?`).bind(id).first();
  return row ? rowToEntry(row, true) : null;
}

async function apiList(request, env, site, sessionData) {
  const result = await env.DB.prepare(SELECT(site) + ORDER).all();
  const entries = (result.results || []).map(row => rowToEntry(row, true)).sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));
  return responseJson({ entries, role:sessionData.role, roleLabel:roleLabel(sessionData.role), canWrite:sessionData.canWrite }, 200, request.method);
}

function createId(entry) {
  const base = (entry.startDate || new Date().toISOString().slice(0, 10)) + '-' + (entry.title || 'history');
  const slug = base.toLowerCase().replace(/[^0-9a-z가-힣]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90) || 'history';
  return `${slug}-${crypto.randomUUID().slice(0, 8)}`;
}

const COLUMNS = Object.freeze({ start_date:'startDate', end_date:'endDate', date_label:'dateLabel', era:'era', organization:'organization', relation_type:'relationType', kind:'kind',
  title:'title', summary:'summary', body_text:'bodyText', place:'place', people_text:'peopleText', source_title:'sourceTitle', source_type:'sourceType', source_ref:'sourceRef',
  verification_status:'verificationStatus', verification_note:'verificationNote', visibility:'visibility', featured:'featured', sort_order:'sortOrder' });
const NAMES = Object.keys(COLUMNS);
const values = entry => NAMES.map(name => name === 'featured' ? (entry.featured ? 1 : 0) : entry[COLUMNS[name]]);

async function apiCreate(request, env, site, sessionData) {
  const body = await request.json().catch(() => null);
  if (!body) return responseJson({ error:'기록 내용을 확인해 주세요.' }, 400, request.method);
  const entry = normalizeEntry(body), problem = entryError(entry);
  if (problem) return responseJson({ error:problem }, 400, request.method);
  const id = createId(entry), now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO ${site.table} (id,${NAMES.join(',')},created_at,updated_at,updated_by) VALUES (${Array(NAMES.length + 4).fill('?').join(',')})`)
      .bind(id, ...values(entry), now, now, sessionData.email),
    saveMeta(env, site, id, 'link_url', entry.linkUrl),
  ]);
  await audit(env, site, sessionData, id, 'create', JSON.stringify({ visibility:entry.visibility, verificationStatus:entry.verificationStatus }));
  return responseJson({ ok:true, entry:await getEntry(env, site, id) }, 201, request.method);
}

async function apiUpdate(request, env, site, sessionData, id) {
  const current = await getEntry(env, site, id);
  if (!current) return responseJson({ error:'연혁 기록을 찾을 수 없습니다.' }, 404, request.method);
  const body = await request.json().catch(() => null);
  if (!body) return responseJson({ error:'기록 내용을 확인해 주세요.' }, 400, request.method);
  const entry = normalizeEntry(body, current), problem = entryError(entry);
  if (problem) return responseJson({ error:problem }, 400, request.method);
  await env.DB.batch([
    env.DB.prepare(`UPDATE ${site.table} SET ${NAMES.map(name => name + '=?').join(',')},updated_at=?,updated_by=? WHERE id=?`)
      .bind(...values(entry), new Date().toISOString(), sessionData.email, id),
    saveMeta(env, site, id, 'link_url', entry.linkUrl),
  ]);
  await audit(env, site, sessionData, id, 'update', JSON.stringify({ visibility:entry.visibility, verificationStatus:entry.verificationStatus }));
  return responseJson({ ok:true, entry:await getEntry(env, site, id) }, 200, request.method);
}

async function apiDelete(request, env, site, sessionData, id) {
  const current = await getEntry(env, site, id);
  if (!current) return responseJson({ error:'연혁 기록을 찾을 수 없습니다.' }, 404, request.method);
  await saveMeta(env, site, id, 'deleted_at', new Date().toISOString()).run();
  await audit(env, site, sessionData, id, 'delete', JSON.stringify({ title:current.title, visibility:current.visibility }));
  return responseJson({ ok:true }, 200, request.method);
}

async function handleApi(request, env, url, site) {
  if (request.method === 'OPTIONS') return new Response(null, { status:204, headers:{'access-control-allow-methods':'GET,POST,PUT,DELETE,OPTIONS','access-control-allow-headers':'authorization,content-type','cache-control':'no-store'} });
  const auth = await historySession(request, env, site);
  if (auth.error) return responseJson({ error:auth.error }, auth.status, request.method);
  const reading = request.method === 'GET' || request.method === 'HEAD';
  if (!reading && !auth.data.canWrite) return responseJson({ error:'기록을 편집할 권한이 없습니다.' }, 403, request.method);
  const suffix = url.pathname.slice(site.api.length).replace(/^\/+/, '');
  if (!suffix) {
    if (reading) return apiList(request, env, site, auth.data);
    if (request.method === 'POST') return apiCreate(request, env, site, auth.data);
    return responseJson({ error:'허용되지 않은 요청입니다.' }, 405, request.method);
  }
  let id = '';
  try { id = decodeURIComponent(suffix.split('/')[0]); } catch {}
  if (!id) return responseJson({ error:'기록 ID가 필요합니다.' }, 400, request.method);
  if (request.method === 'PUT') return apiUpdate(request, env, site, auth.data, id);
  if (request.method === 'DELETE') return apiDelete(request, env, site, auth.data, id);
  if (reading) {
    const entry = await getEntry(env, site, id);
    return entry ? responseJson({ entry, role:auth.data.role }, 200, request.method) : responseJson({ error:'연혁 기록을 찾을 수 없습니다.' }, 404, request.method);
  }
  return responseJson({ error:'허용되지 않은 요청입니다.' }, 405, request.method);
}

// 선교회 연혁 페이지에 필요한 값만 내보낸다(내부 자료참조·검증 메모·편집자는 넣지 않는다).
export function missionHistoryItems(rows = []) {
  return groupHistoryByYear(rows).flatMap(([year, list]) => /^\d{4}$/.test(year) ? list.map(row => ({
    year, date:clean(row.start_date, 10), day:historyDayLabel(row), title:clean(row.title, 300), recurring:isRecurringHistory(row),
    link:historyLink(row.link_url) || '', keys:clean(row.activity_keys, 400).split(/\s+/).filter(Boolean),
  })) : []);
}

function pathMatches(pathname, base) {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  return cleanPath === base || cleanPath === `${base}/`;
}

const ekodiWorkerEntry={
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      for (const site of Object.values(HISTORY_SITES)) {
        if (url.pathname === site.api || url.pathname.startsWith(`${site.api}/`)) return await handleApi(request, env, url, site);
        if (!pathMatches(url.pathname, site.adminPath)) continue;
        if (!['GET','HEAD'].includes(request.method)) return responseJson({ error:'허용되지 않은 요청입니다.' }, 405, request.method);
        const page = responseHtml(renderAdminHistory({ site, embed:url.searchParams.get('embed') === 'my' }), 200, request.method);
        // 「사이트관리」가 같은 출처 프레임으로 연다.
        page.headers.set('x-frame-options', 'SAMEORIGIN');
        page.headers.set('content-security-policy', "frame-ancestors 'self'");
        page.headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
        return page;
      }
      if (pathMatches(url.pathname, MISSION_PUBLIC_API)) {
        if (!['GET','HEAD'].includes(request.method)) return responseJson({ error:'허용되지 않은 요청입니다.' }, 405, request.method);
        const mission = HISTORY_SITES.ekodimission;
        // 지웠거나 비공개로 둔 기록과 짝인 행사는 활동 페이지에서 저절로 다시 들어오지 않게 알려 준다.
        const hidden = await env.DB.prepare(`SELECT m.activity_keys FROM history_entry_meta m LEFT JOIN mission_history_entries e ON e.id=m.entry_id
          WHERE m.site='ekodimission' AND m.activity_keys<>'' AND (m.deleted_at<>'' OR e.visibility='private')`).all();
        return responseJson({ ok:true, items:missionHistoryItems(await listPublic(env, mission)),
          hidden:(hidden.results || []).flatMap(row => clean(row.activity_keys, 400).split(/\s+/)).filter(Boolean) }, 200, request.method);
      }
      if (pathMatches(url.pathname, PUBLIC_PATH)) {
        if (!['GET','HEAD'].includes(request.method)) return responseJson({ error:'허용되지 않은 요청입니다.' }, 405, request.method);
        const entries = await listPublic(env, HISTORY_SITES.ekodichurch);
        const events = await readRegisteredChurchEvents(env);
        return responseHtml(renderPublicHistory(mergeChurchHistory(entries, events)), 200, request.method);
      }
      return responseJson({ error:'not_found' }, 404, request.method);
    } catch (error) {
      console.error('church-history-worker', error);
      if (url.pathname === PUBLIC_PATH || url.pathname === `${PUBLIC_PATH}/`) {
        return responseHtml(renderPublicHistory([]), 503, request.method);
      }
      return responseJson({ error:'역사 아카이브 처리 중 오류가 발생했습니다.' }, 500, request.method);
    }
  }
};
// FOOTER-TRAFFIC-GUARANTEE: public HTML from this route always carries footer visit stats.
// EKODI-EDGE-TRAFFIC-SHIELD-001: this apex route bypasses the Shared Site guard, so it carries its own.
export default withEdgeTrafficShield(withFooterTraffic(ekodiWorkerEntry),{service:'church-history'});
