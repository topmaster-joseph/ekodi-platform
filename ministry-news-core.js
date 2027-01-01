// 에코디 소식지 발행센터 (구 사역소식 통합 발행 허브) — 사이트별 AI가 소식지 초안을 쓰고,
// 최고관리자·중앙 AI가 검토해 공개하며, 한 번 기록한 소식은 알맞은 대상에게 보낸다.
// Pure logic shared by the production worker, the isolated staging worker and tests.
// No storage, network or secrets live here: callers inject a store, an auth resolver and a mailer.

import {
  NEWSLETTER_PANEL_CSS, NEWSLETTER_SITES as SITES, siteKey, siteBySlug, sitePath, issuePath, canManageSite, newsletterGroupId,
  renderSiteNewsletters, renderSiteIssue, renderSiteMy, embedScript,
} from './ekodi-newsletter-module.js';
import { weekPeriod, composeWeeklyNewsletter, newsletterMailBody, hasSiteSources, WEEKLY_SCHEDULE_LABEL } from './site-newsletter-weekly.js';
import { renderSiteNewsletterAdmin } from './site-newsletter-admin-page.js';
export { SITES, siteKey, canManageSite };

export const PUBLIC_PATH = '/sosik';
export const SUBSCRIBE_PATH = '/sosik/subscribe';
export const UNSUBSCRIBE_PATH = '/sosik/unsubscribe';
export const ADMIN_PATH = '/sosik/admin';
// Approved letters/reports are kept as a record and readable by link holders (unlisted, noindex).
export const LETTER_PATH = '/sosik/l';
// 공개된 사이트 소식지 개별 보기.
export const NEWSLETTER_PATH = '/sosik/n';
export const CENTER_NAME = '에코디 소식지';
// Photos uploaded from the admin page live in R2 and are served from ekodi.kr itself.
export const PHOTO_PATH = '/sosik/photo';
export const PHOTO_PREFIX = 'sosik/photos/';
export const PHOTO_MAX_BYTES = 8 * 1024 * 1024;
const PHOTO_TYPES = Object.freeze({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' });
export function photoMagicOk(b, type) {
  if (type === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === 'image/png') return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (type === 'image/webp') return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
  return false;
}
export const PUBLIC_API = '/api/sosik';
export const ADMIN_API = '/api/sosik/admin';
export const SEND_BATCH = 40;

export const ORGS = Object.freeze({
  church: Object.freeze({
    key: 'church', name: '에코디교회', home: '/ekodichurch',
    footer: '에코디교회 (고유번호 307-82-82097) · 에코디교회로 보내 주신 후원금은 기부금영수증 발급이 가능합니다.',
  }),
  mission: Object.freeze({
    key: 'mission', name: '에코디선교회', home: '/ekodimission',
    footer: '에코디선교회 (고유번호 120-82-72255) · 선교회 후원금은 기부금영수증이 발급되지 않습니다.',
  }),
  shared: Object.freeze({ key: 'shared', name: '에코디교회·에코디선교회 공동', home: '/sosik', footer: '' }),
});
export const CONTACT = Object.freeze({ name: '정찬균 목사', email: 'joseph@ekodi.kr', phone: '010-3501-8542' });

export const KINDS = Object.freeze({ news: '사역소식', activity: '활동', history: '이력', prayer: '기도제목' });
export const VISIBILITY = Object.freeze({
  public: '사이트 공개', partners: '후원자·동역자만', report: '기관 보고 전용', private: '내부 메모(보내지 않음)',
});
const VISIBILITY_RANK = Object.freeze({ public: 0, partners: 1, report: 2, private: 9 });
// The widest visibility a channel may carry.
export const CHANNEL_MAX = Object.freeze({ site: 'public', email: 'partners', web_submit: 'report' });
// 외부 제출 페이지(미션펀드 등) 칸별 입력값. 제출 도우미가 칸마다 복사 버튼으로 보여 준다.
export const SUBMIT_PROFILES = Object.freeze({
  missionfund: { site: '미션펀드', fields: [['프로젝트 ID', 'fmd01'], ['프로젝트 ID', 'fmd02'], ['이름', '정찬균'], ['이메일', 'joseph@ekodi.kr']], photos: true, note: '메인사진 1장(상반신 가로)·게시물 대표사진 1장·사역사진 1~10장, 기도편지는 A4 1~2쪽 권장' },
  'missionfund-church': { site: '미션펀드', fields: [['프로젝트 ID', 'ekodilifecare'], ['프로젝트 ID', 'ekodischolarship'], ['이름', '정찬균'], ['이메일', 'joseph@ekodi.kr']], photos: true, note: '프로젝트마다 한 번씩 제출합니다. 사진 3장 이상 권장' },
});
export const CHANNEL_LABEL = Object.freeze({ site: '사이트 공개', email: '메일 발송', web_submit: '기관 보고' });
export const MAIL_CONNECT_URL = 'https://ekodi.kr/mail/admin';
export const MAX_ORG_EMAILS = 10;
export const DISPATCH_KINDS = Object.freeze({ letter: '선교편지', report: '사역보고', prayer: '기도요청' });
export const DISPATCH_STATUS = Object.freeze({
  DRAFT: '초안', APPROVED: '승인됨', PARTIAL: '일부 발송', SENT: '발송 완료',
});

export const SEED_GROUPS = Object.freeze([
  { id: 'newsletter-all', org: 'shared', name: '에코디 소식지 전체', channel: 'email', publicSubscribe: 0, sortOrder: 1, description: '모든 사이트에서 공개한 소식지를 메일로 받습니다' },
  { id: 'newsletter-church', org: 'shared', name: '에코디교회 소식지', channel: 'email', publicSubscribe: 1, sortOrder: 2, description: '에코디교회 사이트 소식지' },
  { id: 'newsletter-mission', org: 'shared', name: '에코디선교회 소식지', channel: 'email', publicSubscribe: 1, sortOrder: 3, description: '에코디선교회 사이트 소식지' },
  { id: 'newsletter-cgma', org: 'shared', name: '청계면상인회 소식지', channel: 'email', publicSubscribe: 1, sortOrder: 4, description: '청계면상인회 사이트 소식지' },
  { id: 'newsletter-platform', org: 'shared', name: 'EKODI 플랫폼 소식지', channel: 'email', publicSubscribe: 1, sortOrder: 5, description: 'EKODI 플랫폼 새 기능·운영 소식' },
  { id: 'newsletter-biz', org: 'shared', name: '에코디비즈 소식지', channel: 'email', publicSubscribe: 1, sortOrder: 6, description: '에코디비즈 사이트 소식지' },
  { id: 'newsletter-mnubiz', org: 'shared', name: '경영동문회 소식지', channel: 'email', publicSubscribe: 1, sortOrder: 7, description: '국립목포대학교 경영동문회 사이트 소식지' },
  { id: 'newsletter-jubilee', org: 'shared', name: '희년세상협동조합 소식지', channel: 'email', publicSubscribe: 1, sortOrder: 8, description: '희년세상협동조합 사이트 소식지' },
  { id: 'newsletter-open', org: 'shared', name: '열린유통협동조합 소식지', channel: 'email', publicSubscribe: 1, sortOrder: 9, description: '열린유통협동조합 사이트 소식지' },
  { id: 'newsletter-mokpo', org: 'shared', name: '목포노회 소식지', channel: 'email', publicSubscribe: 1, sortOrder: 10, description: '목포노회 사이트 소식지' },
  { id: 'newsletter-hammu', org: 'shared', name: '함무시찰회 소식지', channel: 'email', publicSubscribe: 1, sortOrder: 11, description: '함무시찰회 사이트 소식지' },
  { id: 'church-supporters', org: 'church', name: '교회 후원자', channel: 'email', publicSubscribe: 1, sortOrder: 10, description: '에코디교회 후원자에게 보내는 선교편지' },
  { id: 'mission-supporters', org: 'mission', name: '선교회 후원자', channel: 'email', publicSubscribe: 1, sortOrder: 20, description: '에코디선교회 후원자에게 보내는 선교편지' },
  { id: 'prayer-partners', org: 'shared', name: '기도동역자', channel: 'email', publicSubscribe: 1, sortOrder: 30, description: '교회·선교회 공동 기도편지' },
  { id: 'kfm', org: 'shared', name: '한국외국인선교회', channel: 'web_submit', publicSubscribe: 0, sortOrder: 40, description: '사역보고·기도요청 웹 제출 (제출 주소는 관리화면에서 등록)', submitUrl: '' },
  { id: 'missionfund', org: 'mission', name: '미션펀드', channel: 'web_submit', publicSubscribe: 0, sortOrder: 50, description: '미션펀드 에코디선교회 프로젝트(fmd01·fmd02) 소식·기도편지 제출', submitUrl: 'https://missionfund.myeverychurch.com/?c=mfchris' },
  { id: 'missionfund-church', org: 'church', name: '미션펀드 (교회)', channel: 'web_submit', publicSubscribe: 0, sortOrder: 55, description: '미션펀드 에코디교회 프로젝트(ekodilifecare·ekodischolarship) 소식·기도편지 제출', submitUrl: 'https://missionfund.myeverychurch.com/?c=mfchris' },
  { id: 'public-site', org: 'shared', name: '사이트 공개', channel: 'site', publicSubscribe: 0, sortOrder: 60, description: '교회·선교회 사이트와 /sosik 공개 소식' },
]);

export function clean(value, max = 12000) {
  return String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
}
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}
export function isEmail(value) {
  return /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/.test(String(value || ''));
}
// Institution addresses (기관 보고 받는 메일): comma / semicolon / newline separated, de-duplicated.
export function parseEmailList(text) {
  const out = [];
  for (const part of String(text ?? '').split(/[\s,;]+/)) {
    const email = part.trim().toLowerCase();
    if (email && !out.includes(email)) out.push(email);
  }
  return out;
}
export function newId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}
function pick(map, value, fallback) {
  return Object.hasOwn(map, value) ? value : fallback;
}
function safeUrl(value) {
  const text = clean(value, 1000);
  try { const url = new URL(text); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; } catch { return ''; }
}

export function normalizeItem(body = {}, existing = {}) {
  const photos = (Array.isArray(body.photos) ? body.photos : clean(body.photos ?? (existing.photos || []).join('\n'), 8000).split('\n'))
    .map(safeUrl).filter(Boolean).slice(0, 20);
  return {
    org: pick(ORGS, body.org ?? existing.org, 'shared'),
    kind: pick(KINDS, body.kind ?? existing.kind, 'news'),
    eventDate: /^\d{4}-\d{2}-\d{2}$/.test(clean(body.eventDate ?? existing.eventDate, 10)) ? clean(body.eventDate ?? existing.eventDate, 10) : new Date().toISOString().slice(0, 10),
    title: clean(body.title ?? existing.title, 200),
    summary: clean(body.summary ?? existing.summary, 2000),
    body: clean(body.body ?? existing.body, 20000),
    photos,
    visibility: pick(VISIBILITY, body.visibility ?? existing.visibility, 'partners'),
    status: (body.status ?? existing.status) === 'archived' ? 'archived' : 'active',
  };
}

export function visibilityAllowed(visibility, channel) {
  if (visibility === 'private') return false;
  const max = CHANNEL_MAX[channel];
  if (!max) return false;
  return (VISIBILITY_RANK[visibility] ?? 9) <= VISIBILITY_RANK[max];
}
export function orgCompatible(itemOrOrg, dispatchOrg) {
  return itemOrOrg === 'shared' || itemOrOrg === dispatchOrg;
}

// Which selected items may go to which selected groups, and why not.
export function checkSelection({ org, items, groups }) {
  const problems = [];
  if (!['church', 'mission'].includes(org)) problems.push('보내는 곳(교회 또는 선교회)을 선택해 주세요.');
  if (!items.length) problems.push('보낼 소식을 하나 이상 체크해 주세요.');
  if (!groups.length) problems.push('받는 대상을 하나 이상 선택해 주세요.');
  for (const group of groups) {
    if (!orgCompatible(group.org, org)) problems.push(`「${group.name}」은(는) ${ORGS[group.org]?.name || group.org} 대상이라 이 발송에 넣을 수 없습니다.`);
  }
  for (const item of items) {
    if (!orgCompatible(item.org, org)) problems.push(`「${item.title}」은(는) ${ORGS[item.org]?.name} 소식이라 섞을 수 없습니다.`);
    if (item.status === 'archived') problems.push(`「${item.title}」은(는) 보관된 기록입니다.`);
    for (const group of groups) {
      if (!visibilityAllowed(item.visibility, group.channel)) {
        problems.push(`「${item.title}」(${VISIBILITY[item.visibility]})은(는) 「${group.name}」(${CHANNEL_LABEL[group.channel]})에 보낼 수 없습니다.`);
      }
    }
  }
  return { ok: problems.length === 0, problems };
}

export function periodLabelFor(items, explicit = '') {
  if (clean(explicit, 80)) return clean(explicit, 80);
  const months = [...new Set(items.map(item => String(item.eventDate || '').slice(0, 7)).filter(Boolean))].sort();
  if (!months.length) return '';
  const fmt = ym => `${Number(ym.slice(0, 4))}년 ${Number(ym.slice(5, 7))}월`;
  if (months.length === 1) return fmt(months[0]);
  const first = months[0]; const last = months.at(-1);
  return first.slice(0, 4) === last.slice(0, 4) ? `${fmt(first)}–${Number(last.slice(5, 7))}월` : `${fmt(first)}–${fmt(last)}`;
}

function dateText(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  return m ? `${Number(m[2])}월 ${Number(m[3])}일` : '';
}
function itemLine(item) {
  const head = `• ${dateText(item.eventDate)} ${item.title}`.replace(/\s+/g, ' ').trim();
  const detail = [item.summary, item.body].filter(Boolean).join('\n  ');
  return detail ? `${head}\n  ${detail}` : head;
}

// Template composition only — no paid AI. The pastor edits the draft before approval.
export function composeDraft({ org, kind, items, periodLabel = '' }) {
  const orgInfo = ORGS[org];
  const period = periodLabelFor(items, periodLabel);
  const sorted = [...items].sort((a, b) => String(a.eventDate).localeCompare(String(b.eventDate)));
  const prayers = sorted.filter(item => item.kind === 'prayer');
  const stories = sorted.filter(item => item.kind !== 'prayer');
  const label = DISPATCH_KINDS[kind] || DISPATCH_KINDS.letter;
  const subject = `[${orgInfo.name}] ${period ? `${period} ` : ''}${kind === 'report' ? '사역보고 및 기도요청' : label}`;
  const lines = [];
  if (kind === 'report') {
    lines.push(`보고 기관: ${org === 'mission' ? `${orgInfo.name} (한국외국인선교회 무안지부)` : `${orgInfo.name} (한국외국인선교회 무안지부 협력)`}`, `보고 기간: ${period || '(기간 입력)'}`, `보고자: ${CONTACT.name} (${CONTACT.email}, ${CONTACT.phone})`, '');
    lines.push('1. 주요 사역 활동');
    lines.push(...(stories.length ? stories.map(itemLine) : ['• (활동 없음)']));
    lines.push('', '2. 기도요청');
    lines.push(...(prayers.length ? prayers.map(itemLine) : ['• (기도제목 없음)']));
  } else {
    lines.push('사랑하는 동역자님께,', '');
    lines.push(`주님의 은혜와 평강을 전합니다. ${period ? `${period} ` : ''}${orgInfo.name}의 사역을 나눕니다.`, '');
    if (stories.length && kind !== 'prayer') { lines.push('■ 사역 소식'); lines.push(...stories.map(itemLine)); lines.push(''); }
    if (prayers.length || kind === 'prayer') { lines.push('■ 함께 기도해 주세요'); lines.push(...(prayers.length ? prayers.map(itemLine) : stories.map(itemLine))); lines.push(''); }
    lines.push('늘 기도와 사랑으로 함께해 주셔서 감사합니다.', '', `${orgInfo.name} ${CONTACT.name} 드림`);
  }
  lines.push('', '—', orgInfo.footer, `문의: ${CONTACT.name} · ${CONTACT.email} · ${CONTACT.phone}`);
  return { subject, body: lines.join('\n'), periodLabel: period };
}

/* ---------------------------------------------- 한국외국인선교회 본부 격월 보고 ---- */
// 2026-12-09 (owner): 짝수 달 말(25~27일)에 직전 두 달 소식·기도편지를 에코디교회 이름으로 본부에 보낸다.
// 초안은 에코디선교회·에코디교회·에코디 플랫폼 기록을 모아 자동으로 만들고, 검토·승인 후에만 나간다.
export const KFM_CONTACT = Object.freeze({ name: '이배영 사무총장', email: 'lby3131@naver.com', org: '한국외국인선교회 본부' });
export const KFM_DRAFT_DAY = 20;

export function kfmReportPeriod(date = new Date()) {
  const d = new Date(date);
  const kst = new Date(d.getTime() + 9 * 3600 * 1000);
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth() + 1;
  const toMonth = month % 2 === 0 ? month : month + 1;
  const fromMonth = toMonth - 1;
  const pad = n => String(n).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, toMonth, 0)).getUTCDate();
  return {
    year, fromMonth, toMonth,
    from: `${year}-${pad(fromMonth)}-01`, to: `${year}-${pad(toMonth)}-${pad(lastDay)}`,
    label: `${year}년 ${fromMonth}~${toMonth}월`,
    sendWindow: `${year}년 ${toMonth}월 25~27일`,
  };
}

function bullet(item) {
  const head = `• ${item.eventDate ? `${item.eventDate.slice(5).replace('-', '/')} ` : ''}${item.title}`;
  const text = clean(item.summary || item.body, 400).replace(/\s+/g, ' ');
  return text ? `${head} — ${text}` : head;
}

export function composeKfmReport({ period, items = [], churchReports = [] }) {
  const inPeriod = items.filter(i => i.status !== 'archived' && i.visibility !== 'private' && i.eventDate >= period.from && i.eventDate <= period.to)
    .sort((a, b) => String(a.eventDate).localeCompare(String(b.eventDate)));
  const stories = org => inPeriod.filter(i => i.org === org && i.kind !== 'prayer');
  const prayers = inPeriod.filter(i => i.kind === 'prayer');
  const need = text => `• [확인필요: ${text}]`;
  const lines = [
    `받는 분: ${KFM_CONTACT.org} ${KFM_CONTACT.name}님`,
    `보고 기관: 에코디교회 (한국외국인선교회 무안지부 협력 · 에코디선교회)`,
    `보고 기간: ${period.label}`,
    `보고자: ${CONTACT.name} (${CONTACT.email}, ${CONTACT.phone})`,
    '',
    `존경하는 ${KFM_CONTACT.name}님, 주님의 은혜와 평강을 전합니다.`,
    `${period.label} 무안 지역에서 감당한 사역을 보고드리며 기도를 부탁드립니다.`,
    '',
    '1. 에코디선교회 (한국외국인선교회 무안지부) — 외국인 이웃 사역',
    ...(stories('mission').length ? stories('mission').map(bullet) : [need('이 기간 외국인 이웃 모임·방문·지원 내용과 인원')]),
    '',
    '2. 에코디교회 — 지역교회 사역',
    ...(stories('church').map(bullet)),
    ...churchReports.flatMap(r => [r.activities, r.outcomes].map(t => clean(t, 600).replace(/\s+/g, ' ')).filter(Boolean).map(t => `• ${t}`)),
  ];
  if (!stories('church').length && !churchReports.length) lines.push(need('주일모임·토요모임·심야기도회·매일묵상 등 이 기간 교회 사역'));
  lines.push('', '3. 에코디 플랫폼 — 사역을 돕는 디지털 섬김');
  lines.push(...(stories('shared').length ? stories('shared').map(bullet) : [need('이 기간 에코디 플랫폼으로 섬긴 일(예: 소식·기도편지 발송, 교회·선교 사이트 운영)')]));
  lines.push('', '4. 기도제목');
  lines.push(...(prayers.length ? prayers.map(bullet) : [need('외국인 이웃·교회·사역자 가정을 위한 기도제목 2~3가지')]));
  const photos = [...new Set(inPeriod.flatMap(i => i.photos || []))].slice(0, 12);
  if (photos.length) lines.push('', '5. 사역 사진', ...photos.map(src => `사진: ${src}`));
  lines.push('', '늘 기도와 협력으로 함께해 주셔서 감사드립니다.', '', `에코디교회 · 한국외국인선교회 무안지부 ${CONTACT.name} 드림`);
  lines.push('', '—', ORGS.church.footer, `문의: ${CONTACT.name} · ${CONTACT.email} · ${CONTACT.phone}`);
  return {
    subject: `[에코디교회] ${period.label} 사역 소식 및 기도편지 (한국외국인선교회 무안지부)`,
    body: lines.join('\n'),
    itemIds: inPeriod.filter(i => orgCompatible(i.org, 'church')).map(i => i.id),
    needsReview: lines.some(l => l.includes('[확인필요')),
  };
}

// Idempotent per period: returns the existing draft for the period when there is one.
export async function createKfmDraft({ store, now = new Date(), actor = 'system:kfm-schedule', churchReports = async () => [] }) {
  const period = kfmReportPeriod(now);
  const existing = (await store.listDispatches(500)).find(d => d.kind === 'report' && d.groupIds.includes('kfm') && d.periodLabel === period.label);
  if (existing) return { created: false, dispatch: existing, period };
  let reports = [];
  try { reports = await churchReports(period); } catch { reports = []; }
  const draft = composeKfmReport({ period, items: await store.listItems(), churchReports: reports });
  const stamp = new Date(now).toISOString();
  const dispatch = await store.createDispatch({ id: newId('send'), org: 'church', kind: 'report', subject: draft.subject, body: draft.body, periodLabel: period.label, itemIds: draft.itemIds, groupIds: ['kfm'], status: 'DRAFT', sentCount: 0, failedCount: 0, createdAt: stamp, updatedAt: stamp, createdBy: actor });
  return { created: true, dispatch, period };
}

/* ------------------------------------------------- 소식지 발행센터 ---- */
// 사이트마다 성격에 맞는 '사이트 AI' 작성 지침을 둔다. 중앙 AI(conductNewsletterDrafts)가 매달 각 사이트 AI를
// 지휘해 지난달 소식지 초안을 만들고, 사람(최고관리자·사이트 관리자)이 검토해 공개 여부를 정한다.
// 초안에는 '사이트 공개'로 표시된 기록만 쓴다 — 후원자 전용·기관 보고 전용·내부 메모는 절대 싣지 않는다.
export const NEWSLETTER_STATUS = Object.freeze({ DRAFT: '검토 대기', PUBLISHED: '공개', HELD: '보류' });
export const NEWSLETTER_DRAFT_DAY = 1;
// 지난달(KST) 호수. 1일에 돌면 바로 전 달을 정리한다.
export function newsletterPeriod(date = new Date()) {
  const kst = new Date(new Date(date).getTime() + 9 * 3600 * 1000);
  let year = kst.getUTCFullYear(); let month = kst.getUTCMonth(); // 0-based current → previous 1-based
  if (month === 0) { year -= 1; month = 12; }
  const pad = n => String(n).padStart(2, '0');
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { year, month, from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(last)}`, label: `${year}년 ${month}월호` };
}
export function normalizeNewsletter(body = {}, existing = {}) {
  const photos = (Array.isArray(body.photos) ? body.photos : clean(body.photos ?? (existing.photos || []).join('\n'), 8000).split('\n')).map(safeUrl).filter(Boolean).slice(0, 20);
  return {
    title: clean(body.title ?? existing.title, 200),
    summary: clean(body.summary ?? existing.summary, 600),
    body: clean(body.body ?? existing.body, 30000),
    photos,
  };
}
// 사이트 AI: 사이트 성격(어조·구성)에 맞춰 공개 기록만으로 초안을 쓴다. 빈 칸은 [확인필요]로 남겨 사람이 채운다.
export function composeSiteNewsletter({ site, period, items = [] }) {
  const s = SITES[site]; if (!s) throw new Error('unknown_site');
  const mine = items.filter(i => i.visibility === 'public' && i.status !== 'archived' && s.orgs.includes(i.org) && i.eventDate >= period.from && i.eventDate <= period.to)
    .sort((a, b) => String(a.eventDate).localeCompare(String(b.eventDate)));
  const groups = [mine.filter(i => i.kind === 'news' || i.kind === 'activity'), mine.filter(i => i.kind === 'history'), mine.filter(i => i.kind === 'prayer')];
  const lines = [s.ai.intro, ''];
  s.ai.sections.forEach((label, n) => {
    lines.push(`## ${label}`);
    lines.push(...(groups[n].length ? groups[n].map(bullet) : [`• [확인필요: ${s.ai.need[n]}]`]));
    lines.push('');
  });
  lines.push(s.ai.closing);
  const lead = groups[0][0] || mine[0];
  return {
    title: `${s.name} 소식지 ${period.label}`,
    summary: lead ? clean(`${lead.title}${lead.summary ? ` — ${lead.summary}` : ''}`, 300) : `${s.name}의 ${period.label} 소식입니다.`,
    body: lines.join('\n'),
    photos: [...new Set(mine.flatMap(i => i.photos || []))].slice(0, 12),
    itemCount: mine.length,
    needsReview: lines.some(l => l.includes('[확인필요')),
  };
}
// SITE-NEWSLETTER-WEEKLY-001 (2026-12-19 회장 지시): 사이트 AI 초안은 매주 한 호(KST 월~일).
// 같은 사이트·같은 주는 한 번만 만든다. 사람이 손대지 않은 자동 초안은 다시 만들 때 최신 출처로 새로 고친다.
// scheduled=true(월요일 자동)일 때 모인 소식이 하나도 없으면 빈 초안을 만들지 않는다.
const aiStamp = (role, stamp) => `${role}|${stamp}`;
function untouchedAiDraft(n) { return n?.source === 'site_ai' && n.status === 'DRAFT' && !n.reviewedAt && String(n.aiProfile || '').endsWith(`|${n.updatedAt}`); }
export async function createSiteNewsletterDraft({ store, site, now = new Date(), actor = 'system:central-ai', sources = null, current = false, scheduled = false }) {
  const period = weekPeriod(now, { current });
  const existing = (await store.listNewsletters()).find(n => n.site === site && n.periodLabel === period.label && n.source === 'site_ai');
  if (existing && !untouchedAiDraft(existing)) return { created: false, newsletter: existing, period };
  const collected = sources && hasSiteSources(site) ? await sources(site, period).catch(() => null) : null;
  const draft = composeWeeklyNewsletter({ site, period, items: await store.listItems(), sources: collected, now });
  if (scheduled && !draft.itemCount && !existing) return { created: false, skipped: 'empty', period, itemCount: 0 };
  const stamp = new Date(now).toISOString();
  const data = { title: draft.title, summary: draft.summary, body: draft.body, photos: draft.photos, aiProfile: aiStamp(SITES[site].ai.role, stamp), updatedAt: stamp };
  if (existing) {
    const newsletter = await store.updateNewsletter(existing.id, data);
    return { created: false, refreshed: true, newsletter, period, needsReview: draft.needsReview, itemCount: draft.itemCount };
  }
  const newsletter = await store.createNewsletter({
    id: newId('nl'), site, periodLabel: period.label, ...data,
    status: 'DRAFT', source: 'site_ai', createdAt: stamp, createdBy: actor,
    reviewedAt: '', reviewedBy: '', publishedAt: '',
  });
  return { created: true, newsletter, period, needsReview: draft.needsReview, itemCount: draft.itemCount };
}
// 중앙 AI 지휘: 모든 사이트 AI에게 지난주 초안을 맡기고 결과를 모은다. 공개·발송은 언제나 사람이 결정한다.
export async function conductNewsletterDrafts({ store, now = new Date(), sites = Object.keys(SITES), actor = 'system:central-ai', sources = null, scheduled = false }) {
  const results = [];
  for (const site of sites.filter(siteKey)) {
    try { const r = await createSiteNewsletterDraft({ store, site, now, actor, sources, scheduled }); results.push({ site, created: r.created, refreshed: Boolean(r.refreshed), skipped: r.skipped || '', id: r.newsletter?.id || '' }); }
    catch (error) { results.push({ site, created: false, error: clean(error?.message, 200) }); }
  }
  return { period: weekPeriod(now), results };
}

export function letterUrl(dispatch, origin = 'https://ekodi.kr') {
  return `${origin}${LETTER_PATH}/${encodeURIComponent(dispatch.id)}`;
}

export function renderLetter(dispatch) {
  const org = ORGS[dispatch.org] || ORGS.shared;
  const photoLine = /^사진: (https:\/\/[^\s]+)$/;
  const photos = []; const textLines = [];
  for (const line of String(dispatch.body || '').split('\n')) { const m = line.match(photoLine); if (m && safeUrl(m[1])) photos.push(m[1]); else textLines.push(line); }
  const gallery = photos.length ? `<div class="letter-photos">${photos.map(src => `<a href="${escapeHtml(src)}" target="_blank" rel="noopener"><img src="${escapeHtml(src)}" alt="사역 사진" loading="lazy"></a>`).join('')}</div>` : '';
  const paragraphs = textLines.join('\n').split(/\n{2,}/).map(block => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`).join('') + gallery;
  const date = String(dispatch.approvedAt || dispatch.createdAt || '').slice(0, 10);
  return page({
    title: `${dispatch.subject} | ${org.name}`, description: `${org.name} ${DISPATCH_KINDS[dispatch.kind] || ''}`, robots: 'noindex,nofollow,noarchive',
    body: `<main class="wrap"><section class="hero"><p class="muted">${escapeHtml(org.name)} · ${escapeHtml(DISPATCH_KINDS[dispatch.kind] || '')}${date ? ` · ${escapeHtml(date)}` : ''}</p><h1>${escapeHtml(dispatch.subject)}</h1></section><article class="card letter">${paragraphs}</article><p class="muted">이 문서는 링크를 받은 분만 볼 수 있도록 공개 목록에 올리지 않은 기록입니다. 문의: ${escapeHtml(CONTACT.name)} · ${escapeHtml(CONTACT.email)}</p></main>`,
  });
}

export function letterForRecipient(dispatch, recipient, origin = 'https://ekodi.kr') {
  // Reports to an institution are correspondence, not a subscription: no greeting, no unsubscribe footer.
  if (recipient.institutional) {
    const link = letterUrl(dispatch, origin);
    const org = ORGS[dispatch.org]?.name || '';
    return [`한국외국인선교회 본부 담당자님께,`, '', `${org}에서 ${dispatch.periodLabel ? `${dispatch.periodLabel} ` : ''}사역 소식과 기도편지를 보내드립니다.`,
      '아래 링크에서 정리된 내용을 보실 수 있고, 같은 내용을 이 메일 아래에도 붙여 드립니다.', '', `▶ 소식·기도편지 보기: ${link}`, '', '늘 기도와 협력에 감사드립니다.', `${org} ${CONTACT.name} 드림`, '', '────────────', '', dispatch.body].join('\n');
  }
  const link = `${origin}${UNSUBSCRIBE_PATH}?t=${encodeURIComponent(recipient.unsubToken)}`;
  const greeting = recipient.name ? `${recipient.name} 님께\n\n` : '';
  return `${greeting}${dispatch.body}\n\n이 메일은 ${recipient.groupName || '소식'} 수신에 동의하신 분께 보내드립니다.\n더 받지 않으시려면: ${link}`;
}

// Items already delivered to any of the same groups — the "중복 발송 주의" signal.
export function alreadySentMap(dispatches, groupIds) {
  const wanted = new Set(groupIds);
  const map = {};
  for (const dispatch of dispatches) {
    if (!['SENT', 'PARTIAL'].includes(dispatch.status)) continue;
    if (!dispatch.groupIds.some(id => wanted.has(id))) continue;
    for (const itemId of dispatch.itemIds) (map[itemId] ||= []).push({ id: dispatch.id, subject: dispatch.subject, sentAt: dispatch.sentAt });
  }
  return map;
}

export function parseRecipientCsv(text) {
  const rows = []; const rejected = [];
  for (const raw of clean(text, 200000).split('\n')) {
    const line = raw.trim();
    if (!line || /^이름\s*[,\t]/.test(line) || /^name\s*[,\t]/i.test(line)) continue;
    const parts = line.split(/[,\t]/).map(part => part.trim());
    const email = parts.find(isEmail) || '';
    if (!email) { rejected.push(line.slice(0, 120)); continue; }
    const name = parts.find(part => part && part !== email && !/^[0-9+\-\s()]{7,}$/.test(part)) || '';
    const phone = parts.find(part => /^[0-9+\-\s()]{7,}$/.test(part)) || '';
    rows.push({ name: clean(name, 80), email: email.toLowerCase(), phone: clean(phone, 40) });
  }
  return { rows, rejected };
}

/* ------------------------------------------------------------------ HTML ---- */

function page({ title, description = '', body, robots = 'index,follow', canonical = '' }) {
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><meta name="robots" content="${robots}">
${canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}">` : ''}
<style>
:root{--ink:#15231d;--muted:#5f6d65;--line:#dde6e0;--paper:#f6f9f7;--green:#1f6a4b;--soft:#eaf4ee;--amber:#7a5310;--red:#a43636;--w:min(980px,calc(100% - 28px))}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:Pretendard,"Noto Sans KR",system-ui,-apple-system,sans-serif;line-height:1.7}
.top{position:sticky;top:0;z-index:5;background:rgba(246,249,247,.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.top>div,.wrap,.foot>div{width:var(--w);margin:0 auto}.top>div{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0}
.brand{font-weight:800;color:inherit;text-decoration:none;letter-spacing:-.03em}.nav{display:flex;gap:6px;flex-wrap:wrap}
.nav a,.btn,button{appearance:none;border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:999px;padding:8px 13px;font:inherit;font-size:13px;text-decoration:none;cursor:pointer}
.nav a.on,.btn.primary,button.primary{background:var(--green);border-color:var(--green);color:#fff}button:disabled{opacity:.5;cursor:not-allowed}
.hero{padding:44px 0 22px}.hero h1{font-size:clamp(30px,6vw,48px);letter-spacing:-.05em;line-height:1.15;margin:0 0 10px}.hero p{color:var(--muted);margin:0;max-width:680px}
.tabs{display:flex;gap:6px;margin:18px 0}.cards{display:grid;gap:12px;padding-bottom:40px}
.card{background:#fff;border:1px solid var(--line);border-radius:18px;padding:18px 20px}.card h2{font-size:19px;margin:6px 0;letter-spacing:-.03em}.card p{margin:6px 0;color:#34433b}
.meta{display:flex;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--muted)}.tag{background:var(--soft);color:var(--green);border-radius:999px;padding:2px 8px;font-weight:700}
.photos{display:flex;gap:8px;overflow-x:auto;margin-top:10px}.photos img{height:120px;border-radius:12px;object-fit:cover}
.letter p{line-height:1.8}.letter-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:14px}.letter-photos img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:14px;box-shadow:0 4px 14px rgba(0,0,0,.12)}
.empty{padding:36px;text-align:center;color:var(--muted);border:1px dashed var(--line);border-radius:18px;background:#fff}
form.box{background:#fff;border:1px solid var(--line);border-radius:18px;padding:20px;display:grid;gap:12px;max-width:560px}
label.f{display:grid;gap:4px;font-size:13px;font-weight:700}label.f input{border:1px solid var(--line);border-radius:10px;padding:10px;font:inherit}
.check{display:flex;gap:8px;align-items:flex-start;font-size:14px}.hp{position:absolute;left:-5000px}
.done{background:var(--soft);border:1px solid #c9ddd1;border-radius:18px;padding:20px}.err{color:var(--red);font-size:13px}
.foot{border-top:1px solid var(--line);margin-top:30px;color:var(--muted);font-size:12px}.foot>div{padding:20px 0}
.top>div.stack{display:grid;gap:8px;justify-content:stretch}.brand{font-size:18px}.subnav{display:flex;gap:5px;flex-wrap:wrap;align-items:center}
.subnav a{border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:999px;padding:6px 11px;font-size:13px;text-decoration:none;white-space:nowrap}.subnav a.on{background:var(--green);border-color:var(--green);color:#fff}
.subnav form{margin:0;display:flex;gap:4px}.subnav select{border:1px solid var(--line);border-radius:999px;padding:6px 8px;font:inherit;font-size:13px;background:#fff;color:var(--ink);max-width:56vw}.subnav select.on{border-color:var(--green);color:var(--green);font-weight:700}
.nl{display:grid;grid-template-columns:96px 1fr;gap:14px;align-items:start}.nl .cover{width:96px;height:96px;border-radius:14px;object-fit:cover;background:linear-gradient(135deg,#dfeee5,#f3ead6)}
.nl .acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.sec-title{font-size:15px;color:var(--muted);margin:26px 0 10px;letter-spacing:-.02em}
.cta{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap;background:linear-gradient(135deg,#1f6a4b,#2f7d5a);color:#fff;border-radius:18px;padding:16px 18px;margin:8px 0 18px}.cta p{margin:0;color:#e6f1ea;font-size:13px}.cta .btn{background:#fff;color:var(--green);border-color:#fff;font-weight:700}
.issue h2{font-size:18px;margin:22px 0 6px;letter-spacing:-.03em}.issue ul{padding-left:18px;margin:6px 0}.issue li{margin:4px 0}
@media(max-width:520px){.nl{grid-template-columns:64px 1fr}.nl .cover{width:64px;height:64px}}
</style></head><body>${body}</body></html>`;
}

// 선교편지 받기·수신거부 화면의 머리글. 사이트 소식지는 각 사이트 메뉴(에코디 소식지 모듈)에서 받는다.
function chrome(active, inner) {
  const link = (href, label, key) => `<a href="${href}"${key === active ? ' class="on"' : ''}>${label}</a>`;
  return `<header class="top"><div class="stack"><a class="brand" href="${SITES.church.home}">에코디교회 · 에코디선교회</a><nav class="subnav" aria-label="메뉴">${link(sitePath('church'), '에코디교회 소식지', 'church')}${link(sitePath('mission'), '에코디선교회 소식지', 'mission')}${link(SUBSCRIBE_PATH, '선교편지 받기', 'subscribe')}</nav></div></header>
<main class="wrap">${inner}</main>
<footer class="foot"><div><strong>에코디교회 · 에코디선교회</strong><br>문의: ${CONTACT.name} · ${CONTACT.email} · ${CONTACT.phone}<br><a href="${SITES.church.home}">에코디교회</a> · <a href="${SITES.mission.home}">에코디선교회</a></div></footer>`;
}

export function renderSubscribe(groups = [], want = '') {
  const pre = want === 'all' ? 'newsletter-all' : (siteKey(want) ? `newsletter-${want}` : '');
  const box = group => `<label class="check"><input type="checkbox" name="groups" value="${escapeHtml(group.id)}"${group.id === pre ? ' checked' : ''}> <span><strong>${escapeHtml(group.name)}</strong><br><small>${escapeHtml(group.description || '')}</small></span></label>`;
  const open = groups.filter(group => group.channel === 'email' && group.publicSubscribe && group.active);
  const letters = []; const others = open.filter(g => !g.id.startsWith('newsletter-'));
  const options = (letters.length ? `<p style="margin:0;font-size:13px;color:var(--muted)">에코디 소식지</p>${letters.map(box).join('')}` : '') + (others.length ? `<p style="margin:8px 0 0;font-size:13px;color:var(--muted)">선교편지·기도편지</p>${others.map(box).join('')}` : '');
  return page({
    title: '선교편지 받기 · 에코디교회·에코디선교회', description: '에코디교회·에코디선교회의 선교편지와 기도편지를 메일로 받아보세요.',
    canonical: 'https://ekodi.kr/sosik/subscribe',
    body: chrome('subscribe', `<section class="hero"><h1>선교편지 받기</h1><p>받고 싶은 편지를 고르고 메일 주소를 남겨 주세요. 사이트 소식지는 각 사이트의 「소식지」 메뉴에서 받을 수 있습니다. 언제든 메일 하단 링크로 수신을 그만둘 수 있습니다.</p></section>
<form class="box" id="sub"><label class="f">이름<input name="name" maxlength="80" autocomplete="name"></label><label class="f">이메일 (필수)<input name="email" type="email" required maxlength="200" autocomplete="email"></label>
<fieldset style="border:0;padding:0;margin:0;display:grid;gap:10px"><legend style="font-weight:700;font-size:13px;margin-bottom:6px">받을 소식</legend>${options || '<p>지금은 신청을 받고 있지 않습니다.</p>'}</fieldset>
<label class="hp" aria-hidden="true">웹사이트<input name="website" tabindex="-1" autocomplete="off"></label>
<label class="check"><input type="checkbox" name="consent" required> <span>소식지·선교편지 발송을 위해 이름과 이메일을 수집·이용하는 데 동의합니다. (수신거부 시까지 보관)</span></label>
<button class="primary" type="submit">신청하기</button><p class="err" id="err" role="alert"></p></form>
<div class="done" id="done" hidden><strong>신청이 정상적으로 접수되었습니다.</strong><p>선택하신 소식을 메일로 보내 드리겠습니다. 문의는 ${CONTACT.name}(${CONTACT.email}, ${CONTACT.phone})께 연락해 주세요.</p></div>
<script>
document.getElementById('sub').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const err=document.getElementById('err');err.textContent='';
const groups=f.getAll('groups');if(!groups.length){err.textContent='받을 소식을 하나 이상 골라 주세요.';return}
const r=await fetch('${PUBLIC_API}/subscribe',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:f.get('name'),email:f.get('email'),groups,consent:f.get('consent')==='on',website:f.get('website')})}).catch(()=>null);
const d=r?await r.json().catch(()=>({})):{};if(!r||!r.ok){err.textContent=d.error||'신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';return}
e.target.hidden=true;document.getElementById('done').hidden=false;};
</script>`),
  });
}

export function renderUnsubscribe(token, recipient) {
  const valid = Boolean(recipient);
  return page({
    title: '수신거부 · 에코디', robots: 'noindex,nofollow',
    body: chrome('', `<section class="hero"><h1>메일 수신거부</h1><p>${valid ? `「${escapeHtml(recipient.groupName || '사역소식')}」 메일을 더 받지 않으시려면 아래 버튼을 눌러 주세요.` : '링크가 올바르지 않거나 이미 처리되었습니다.'}</p></section>
${valid ? `<form class="box" id="un"><button class="primary" type="submit">수신거부</button><p class="err" id="err" role="alert"></p></form>
<div class="done" id="done" hidden><strong>수신거부가 정상적으로 처리되었습니다.</strong><p>앞으로 이 메일은 보내지 않습니다. 문의: ${CONTACT.name} (${CONTACT.email})</p></div>
<script>document.getElementById('un').onsubmit=async e=>{e.preventDefault();const r=await fetch('${PUBLIC_API}/unsubscribe',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:${JSON.stringify(String(token || ''))}})}).catch(()=>null);
if(!r||!r.ok){document.getElementById('err').textContent='처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';return}e.target.hidden=true;document.getElementById('done').hidden=false;};</script>` : ''}`),
  });
}

export function renderWordExport(dispatch) {
  const body = escapeHtml(dispatch.body).replace(/\n/g, '<br>');
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${escapeHtml(dispatch.subject)}</title>
<style>body{font-family:"맑은 고딕","Malgun Gothic",sans-serif;font-size:11pt;line-height:1.7}h1{font-size:16pt}</style></head><body><h1>${escapeHtml(dispatch.subject)}</h1><p>${body}</p></body></html>`;
}

/* ----------------------------------------------------------------- Admin ---- */

function adminClient() {
  const API = '/api/sosik/admin';
  const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const SESSION_KEY = 'ekodi-sosik-session';
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const state = { me: null, items: [], groups: [], recipients: [], dispatches: [], news: [], newsCur: null, selected: new Set(), current: null, tab: 'news', editing: '' };
  let token = '';
  const L = {
    org: { church: '교회', mission: '선교회', shared: '공동' },
    kind: { news: '사역소식', activity: '활동', history: '이력', prayer: '기도제목' },
    vis: { public: '사이트 공개', partners: '후원자·동역자만', report: '기관 보고 전용', private: '내부 메모' },
    status: { DRAFT: '초안', APPROVED: '승인됨', PARTIAL: '일부 발송', SENT: '발송 완료' },
    channel: { site: '사이트 공개', email: '메일', web_submit: '기관 보고' },
  };
  function stored() { try { const v = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); return v?.accessToken ? v : null; } catch { return null; } }
  function central() {
    try { const v = JSON.parse(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token') || 'null'); if (v?.access_token && (!v.expires_at || v.expires_at > Date.now() / 1000 + 60)) return { accessToken: v.access_token }; } catch {}
    try { const t = sessionStorage.getItem('ekodi-auth-token'); if (t) return { accessToken: t }; } catch {}
    return null;
  }
  async function handoff() {
    const params = new URLSearchParams(location.hash.slice(1)); const hash = params.get('ekodi_token');
    if (!hash) return stored() || central();
    const r = await fetch(SUPABASE_URL + '/auth/v1/verify', { method: 'POST', headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ token_hash: hash, type: params.get('ekodi_type') || 'email' }) });
    const d = await r.json().catch(() => ({})); if (!r.ok || !d.access_token) throw new Error('로그인 연결에 실패했습니다.');
    const v = { accessToken: d.access_token }; sessionStorage.setItem(SESSION_KEY, JSON.stringify(v)); history.replaceState(null, '', location.pathname + location.search); return v;
  }
  function login() { const u = new URL('https://ekodi.kr/auth/'); u.searchParams.set('site', 'church'); u.searchParams.set('return_to', location.origin + location.pathname); location.href = u.href; }
  async function api(path = '', options = {}) {
    const r = await fetch(API + path, { ...options, cache: 'no-store', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', ...(options.headers || {}) } });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { sessionStorage.removeItem(SESSION_KEY); login(); throw new Error('로그인이 필요합니다.'); }
    if (!r.ok) throw Object.assign(new Error(d.error || '처리하지 못했습니다.'), { data: d });
    return d;
  }
  function say(text, type = '') { const n = $('state'); n.textContent = text; n.dataset.type = type; }
  function orgOptions(allowShared = true) { return (state.me?.orgs || []).concat(allowShared ? ['shared'] : []).map(o => `<option value="${o}">${L.org[o]}</option>`).join(''); }
  function tab(name) {
    state.tab = name; document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('primary', b.dataset.tab === name));
    document.querySelectorAll('.pane').forEach(p => { p.hidden = p.id !== 'pane-' + name; }); render();
  }
  function render() { ({ news: renderNews, items: renderItems, send: renderSend, people: renderPeople, log: renderLog })[state.tab]?.(); }

  const NS = { DRAFT: '검토 대기', PUBLISHED: '공개', HELD: '보류' };
  function siteName(k) { return (state.me?.sites || []).find(x => x.key === k)?.name || k; }
  function renderNews() {
    const f = $('nStatus').value; const fs = $('nSiteF').value;
    const rows = state.news.filter(n => (!f || n.status === f) && (!fs || n.site === fs));
    const waiting = state.news.filter(n => n.status === 'DRAFT').length;
    $('nCount').textContent = waiting ? `검토 대기 ${waiting}건` : '검토 대기 소식지가 없습니다';
    $('nList').innerHTML = rows.map(n => `<article class="row${state.newsCur?.id === n.id ? ' sel' : ''}"><div class="grow"><div class="meta"><span class="b">${esc(siteName(n.site))}</span> <b>${esc(n.periodLabel)}</b> <span class="b ${n.status === 'PUBLISHED' ? 'ok' : (n.status === 'HELD' ? 'warn' : '')}">${NS[n.status]}</span> <small>${n.source === 'site_ai' ? esc(n.aiProfile || '사이트 AI') + ' 초안' : '직접 작성'}</small>${/\[확인필요/.test(n.body) ? ' <span class="b warn">확인필요</span>' : ''}</div>
<h3>${esc(n.title)}</h3><p>${esc(n.summary)}</p></div><div class="acts"><button type="button" data-nopen="${esc(n.id)}">${n.status === 'DRAFT' ? '검토' : '열기'}</button></div></article>`).join('') || '<div class="empty">소식지가 없습니다. 위에서 「사이트 AI 초안 만들기」를 눌러 보세요.</div>';
    document.querySelectorAll('[data-nopen]').forEach(b => b.onclick = () => { state.newsCur = state.news.find(n => n.id === b.dataset.nopen); renderNews(); renderNewsBox(); $('nBox').scrollIntoView({ behavior: 'smooth' }); });
  }
  function renderNewsBox() {
    const n = state.newsCur; $('nBox').hidden = !n; if (!n) return;
    $('nHead').textContent = `${siteName(n.site)} · ${n.periodLabel} · ${NS[n.status]}`;
    $('nTitle').value = n.title; $('nSummary').value = n.summary; $('nBody').value = n.body; $('nPhotos').value = (n.photos || []).join('\n');
    $('btnNPublish').hidden = !state.me.canApprove || n.status === 'PUBLISHED'; $('btnNHold').hidden = !state.me.canApprove || n.status === 'HELD';
    const slug = (state.me.sites || []).find(x => x.key === n.site)?.slug || ''; const link = location.origin + '/sosik/' + slug + '/n/' + encodeURIComponent(n.id);
    $('nLink').innerHTML = n.status === 'PUBLISHED' ? `공개 주소: <a href="${esc(link)}" target="_blank" rel="noopener">${esc(link)}</a>` : '아직 공개되지 않았습니다. 검토 후 「공개」를 누르면 그 사이트 소식지 메뉴에 보입니다.';
  }
  async function loadNews() { state.news = (await api('/newsletters')).newsletters || []; if (state.newsCur) state.newsCur = state.news.find(n => n.id === state.newsCur.id) || null; render(); renderNewsBox(); }
  async function siteAiDraft() {
    say('사이트 AI가 초안을 쓰는 중…');
    try { const d = await api('/newsletters/draft', { method: 'POST', body: JSON.stringify({ site: $('nSite').value }) }); state.newsCur = d.newsletter; await loadNews(); say(d.created ? `${d.period.label} 초안을 만들었습니다. [확인필요]를 채우고 검토해 주세요.` : `${d.period.label} 초안이 이미 있어 그 초안을 열었습니다.`, 'ok'); }
    catch (x) { say(x.message, 'error'); }
  }
  async function conductAll() {
    say('중앙 AI가 모든 사이트 AI에게 초안을 맡기는 중…');
    try { const d = await api('/newsletters/conduct', { method: 'POST', body: '{}' }); await loadNews(); const made = d.results.filter(r => r.created).length; say(`${d.period.label}: 새 초안 ${made}건 · 이미 있음 ${d.results.length - made}건`, 'ok'); }
    catch (x) { say(x.message, 'error'); }
  }
  async function newManual() {
    try { const d = await api('/newsletters', { method: 'POST', body: JSON.stringify({ site: $('nSite').value, title: '' }) }); state.newsCur = d.newsletter; await loadNews(); say('새 소식지를 만들었습니다. 내용을 써 주세요.', 'ok'); }
    catch (x) { say(x.message, 'error'); }
  }
  async function saveNews() {
    const n = state.newsCur; if (!n) return null; say('저장 중…');
    try { const d = await api('/newsletters/' + encodeURIComponent(n.id), { method: 'PUT', body: JSON.stringify({ title: $('nTitle').value, summary: $('nSummary').value, body: $('nBody').value, photos: $('nPhotos').value }) }); state.newsCur = d.newsletter; await loadNews(); say('저장했습니다.', 'ok'); return d.newsletter; }
    catch (x) { say(x.message, 'error'); return null; }
  }
  async function decideNews(action) {
    if (action === 'publish' && !confirm('이 소식지를 공개할까요? 누구나 볼 수 있게 됩니다.')) return;
    if (!(await saveNews())) return;
    try { const d = await api('/newsletters/' + encodeURIComponent(state.newsCur.id) + '/' + action, { method: 'POST', body: '{}' }); state.newsCur = d.newsletter; await loadNews(); say(d.message, 'ok'); }
    catch (x) { say(x.message, 'error'); }
  }

  function renderItems() {
    const q = $('q').value.trim().toLowerCase(); const fo = $('fOrg').value; const fk = $('fKind').value;
    const rows = state.items.filter(i => (!fo || i.org === fo) && (!fk || i.kind === fk) && (!q || (i.title + ' ' + i.summary).toLowerCase().includes(q)));
    $('itemList').innerHTML = rows.map(i => `<article class="row${state.selected.has(i.id) ? ' sel' : ''}"><label class="pick"><input type="checkbox" data-pick="${esc(i.id)}"${state.selected.has(i.id) ? ' checked' : ''}${i.visibility === 'private' ? ' disabled title="내부 메모는 보낼 수 없습니다"' : ''}></label>
<div class="grow"><div class="meta"><b>${esc(i.eventDate)}</b> <span class="b">${L.org[i.org]}</span> <span class="b">${L.kind[i.kind]}</span> <span class="b v-${esc(i.visibility)}">${L.vis[i.visibility]}</span>${i.sentCount ? ` <span class="b warn">${i.sentCount}회 발송됨</span>` : ''}</div>
<h3>${esc(i.title)}</h3><p>${esc(i.summary)}</p>${(i.photos || []).length ? `<div class="thumbs">${i.photos.slice(0, 4).map(src => `<img src="${esc(src)}" alt="" loading="lazy">`).join('')}</div>` : ''}</div><div class="acts"><button type="button" data-edit="${esc(i.id)}">수정</button><button type="button" class="danger" data-arch="${esc(i.id)}">보관</button></div></article>`).join('') || '<div class="empty">기록이 없습니다. 오른쪽에서 첫 소식을 기록해 보세요.</div>';
    $('pickCount').textContent = state.selected.size ? `${state.selected.size}개 선택됨 → 「보내기」 탭에서 대상 선택` : '보낼 소식을 체크해 고르세요';
    document.querySelectorAll('[data-pick]').forEach(n => n.onchange = () => { n.checked ? state.selected.add(n.dataset.pick) : state.selected.delete(n.dataset.pick); renderItems(); });
    document.querySelectorAll('[data-edit]').forEach(n => n.onclick = () => editItem(n.dataset.edit));
    document.querySelectorAll('[data-arch]').forEach(n => n.onclick = () => archiveItem(n.dataset.arch));
  }
  function photoList() { return $('iPhotos').value.split('\n').map(v => v.trim()).filter(Boolean); }
  function renderPhotoGrid() {
    $('iPhotoGrid').innerHTML = photoList().map((src, n) => `<figure><img src="${esc(src)}" alt=""><button type="button" data-unphoto="${n}" aria-label="사진 빼기">✕</button></figure>`).join('');
    document.querySelectorAll('[data-unphoto]').forEach(b => b.onclick = () => { const list = photoList(); list.splice(Number(b.dataset.unphoto), 1); $('iPhotos').value = list.join('\n'); renderPhotoGrid(); });
  }
  async function uploadPhotos(files) {
    for (const file of [...files].slice(0, 20)) {
      if (photoList().length >= 20) { say('사진은 20장까지 넣을 수 있습니다.', 'error'); break; }
      say(`사진 올리는 중… ${file.name}`);
      const r = await fetch(API + '/photos', { method: 'POST', cache: 'no-store', headers: { authorization: 'Bearer ' + token, 'content-type': file.type || 'application/octet-stream' }, body: file });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.url) { say(d.error || '사진을 올리지 못했습니다.', 'error'); continue; }
      $('iPhotos').value = [...photoList(), d.url].join('\n'); renderPhotoGrid();
    }
    say('사진을 올렸습니다. 저장을 눌러 기록에 넣어 주세요.', 'ok');
  }
  async function gdoc(mode) {
    if (!state.current) return;
    try {
      const d = await api('/dispatches/' + encodeURIComponent(state.current.id) + '/gdoc?mode=' + mode, { method: 'POST', body: '{}' });
      state.current = d.dispatch; renderDispatch();
      if (mode === 'push') { say('구글문서와 연결했습니다. 새 창에서 함께 편집할 수 있어요.', 'ok'); if (d.url) window.open(d.url, '_blank', 'noopener'); }
      else say(d.pulled ? '구글문서에서 고친 내용을 가져왔습니다.' : '구글문서에 새 수정이 없습니다.', 'ok');
    } catch (e) { say(e.message, 'error'); }
  }
  async function kfmDraft() {
    try {
      const d = await api('/kfm-draft', { method: 'POST', body: '{}' });
      state.current = d.dispatch; await loadLog(); tab('send'); renderDispatch();
      say(d.created ? `${d.period.label} 본부 보고 초안을 만들었습니다. 내용을 검토·수정한 뒤 승인해 주세요.` : `${d.period.label} 본부 보고 초안이 이미 있어 그 초안을 열었습니다.`, 'ok');
    } catch (e) { say(e.message, 'error'); }
  }
  function resetItemForm() { state.editing = ''; $('itemForm').reset(); setTimeout(renderPhotoGrid); $('iOrg').innerHTML = orgOptions(); $('iDate').value = new Date().toISOString().slice(0, 10); $('iVis').value = 'partners'; $('itemTitle').textContent = '새 기록'; }
  function editItem(id) {
    const i = state.items.find(x => x.id === id); if (!i) return; state.editing = id;
    $('iOrg').innerHTML = orgOptions(); $('iOrg').value = i.org; $('iKind').value = i.kind; $('iDate').value = i.eventDate; $('iTitle').value = i.title; $('iSummary').value = i.summary; $('iBody').value = i.body; $('iPhotos').value = (i.photos || []).join('\n'); $('iVis').value = i.visibility; renderPhotoGrid();
    $('itemTitle').textContent = '기록 수정'; $('itemForm').scrollIntoView({ behavior: 'smooth' });
  }
  async function archiveItem(id) { const i = state.items.find(x => x.id === id); if (!i || !confirm(`「${i.title}」을(를) 보관할까요? 공개·발송 목록에서 빠집니다.`)) return; await api('/items/' + encodeURIComponent(id), { method: 'DELETE' }); state.selected.delete(id); await loadItems(); say('보관했습니다.', 'ok'); }
  async function saveItem(e) {
    e.preventDefault(); const body = { org: $('iOrg').value, kind: $('iKind').value, eventDate: $('iDate').value, title: $('iTitle').value, summary: $('iSummary').value, body: $('iBody').value, photos: $('iPhotos').value, visibility: $('iVis').value };
    say('저장 중…');
    try { if (state.editing) await api('/items/' + encodeURIComponent(state.editing), { method: 'PUT', body: JSON.stringify(body) }); else await api('/items', { method: 'POST', body: JSON.stringify(body) }); resetItemForm(); await loadItems(); say('저장했습니다.', 'ok'); } catch (x) { say(x.message, 'error'); }
  }

  function renderSend() {
    const picked = state.items.filter(i => state.selected.has(i.id));
    $('sendPicked').innerHTML = picked.map(i => `<li>${esc(i.eventDate)} · ${L.org[i.org]} · ${esc(i.title)} <small>(${L.vis[i.visibility]})</small></li>`).join('') || '<li>「기록」 탭에서 보낼 소식을 먼저 체크해 주세요.</li>';
    $('sOrg').innerHTML = orgOptions(false);
    const org = $('sOrg').value;
    $('sendGroups').innerHTML = state.groups.filter(g => g.active && (g.org === 'shared' || g.org === org)).map(g => `<label class="check"><input type="checkbox" name="sg" value="${esc(g.id)}"> <span><b>${esc(g.name)}</b> <small>${L.channel[g.channel]}${g.channel === 'email' ? ` · ${g.activeCount || 0}명` : ''}${g.channel === 'web_submit' && g.activeCount ? ` · 메일 ${g.activeCount}곳` : ''}</small></span></label>`).join('');
    renderDispatch();
  }
  function renderDispatch() {
    const d = state.current; $('draftBox').hidden = !d; if (!d) return;
    $('dSubject').value = d.subject; $('dBody').value = d.body; $('dStatus').textContent = L.status[d.status] + (d.sentCount ? ` · ${d.sentCount}명 발송` : '') + (d.failedCount ? ` · 실패 ${d.failedCount}` : '');
    const editable = d.status === 'DRAFT'; $('dSubject').disabled = !editable; $('dBody').disabled = !editable;
    $('btnGdoc').hidden = !editable || !d.gdocAvailable; $('btnGdocPull').hidden = !editable || !d.gdoc;
    $('gdocNote').hidden = !d.gdoc; $('gdocNote').innerHTML = d.gdoc ? `구글문서와 연동됨 · <a href="${esc(d.gdoc.url)}" target="_blank" rel="noopener">구글문서 열기</a> · 웹에서 저장하면 구글문서에도, 구글문서에서 고친 내용은 이 초안을 열 때 웹에도 반영됩니다.` : '';
    const link = location.origin + '/sosik/l/' + encodeURIComponent(d.id);
    $('dLink').hidden = editable; $('dLink').innerHTML = editable ? '' : `보관 기록·공유 링크: <a href="${esc(link)}" target="_blank" rel="noopener">${esc(link)}</a>`;
    $('btnSaveDraft').hidden = !editable; $('btnApprove').hidden = !editable || !state.me.canApprove;
    const mailable = d.groups.some(g => g.channel === 'email' || (g.channel === 'web_submit' && (state.groups.find(x => x.id === g.id)?.activeCount || 0) > 0));
    const sender = state.me.senders?.[d.org] || {};
    $('btnSend').hidden = !['APPROVED', 'PARTIAL'].includes(d.status) || !mailable;
    $('btnSend').disabled = !sender.ready; $('btnTest').disabled = !sender.ready;
    $('mailNote').hidden = false;
    $('mailNote').innerHTML = sender.ready ? `보내는 메일: <b>${esc(sender.address)}</b> (발송 연결됨)` : `보내는 메일 <b>${esc(sender.address || '미지정')}</b>이 아직 발송 연결되지 않았습니다. <a href="${esc(state.me.connectUrl)}" target="_blank" rel="noopener">에코디 메일 관리</a>에서 이 계정의 Gmail 발송 권한을 연결해 주세요. 승인·워드 파일·제출 기록은 지금도 쓸 수 있습니다.`;
    $('dWarn').innerHTML = (d.alreadySent || []).map(w => `<li>⚠ ${esc(w)}</li>`).join('');
    $('dSubmit').innerHTML = d.groups.filter(g => g.channel === 'web_submit').map(g => {
      const done = (d.submissions || []).includes(g.id);
      const emails = state.groups.find(x => x.id === g.id)?.contactEmail || '';
      const p = g.submitProfile;
      const ready = ['APPROVED', 'PARTIAL', 'SENT'].includes(d.status);
      const helper = p ? `<div class="helper"><p class="meta">제출 도우미 · ${esc(p.site)} — ① 제출 페이지를 열고 ② 아래 칸을 하나씩 눌러 복사·붙여넣기 ③ 사진을 올린 뒤 ④ 제출 완료 표시. ${esc(p.note || '')}</p><div class="copies">${p.fields.map(([k, v]) => `<button type="button" data-val="${esc(v)}">${esc(k)}: <b>${esc(v)}</b></button>`).join('')}<button type="button" data-val="${esc(d.subject)}">제목 복사</button><button type="button" data-val="${esc(d.body.replace(/^사진: https:\/\/\S+$/gm, '').trim())}">기도편지 본문 복사</button></div>${p.photos && (d.photos || []).length ? `<div class="photo-grid">${d.photos.map(src => `<figure><a href="${esc(src)}" download target="_blank" rel="noopener"><img src="${esc(src)}" alt="사진 받기"></a></figure>`).join('')}</div><p class="meta">사진을 눌러 내려받은 뒤 제출 페이지에 올리세요.</p>` : ''}</div>` : '';
      return `<div class="sub"><b>${esc(g.name)}</b> ${emails ? `<small>메일: ${esc(emails)} — 「메일 발송」에 함께 포함</small>` : ''} ${g.submitUrl ? `<a class="btn primary" href="${esc(g.submitUrl)}" target="_blank" rel="noopener">제출 페이지 열기</a>` : (emails ? '' : '<small>받는 메일·제출 주소 미등록 — 「대상·수신자」 탭에서 등록</small>')} ${p ? '' : '<button type="button" data-copy>본문 복사</button>'} ${done ? '<span class="b ok">보고 완료</span>' : (ready ? `<button type="button" data-submitted="${esc(g.id)}">제출 완료 표시</button>` : '<small>승인 후 제출</small>')}${helper}</div>`;
    }).join('');
    document.querySelectorAll('[data-copy]').forEach(n => n.onclick = async () => { await navigator.clipboard.writeText(d.subject + '\n\n' + d.body); say('본문을 복사했습니다. 제출 페이지에 붙여 넣으세요.', 'ok'); });
    document.querySelectorAll('[data-val]').forEach(n => n.onclick = async () => { try { await navigator.clipboard.writeText(n.dataset.val); n.classList.add('primary'); say('복사했습니다. 제출 페이지의 해당 칸에 붙여 넣으세요.', 'ok'); } catch { say('복사가 막혔습니다. 직접 선택해 복사해 주세요.', 'error'); } });
    document.querySelectorAll('[data-submitted]').forEach(n => n.onclick = () => act('/submitted', { groupId: n.dataset.submitted }));
    $('btnExport').onclick = async () => { try { const r = await fetch(API + '/dispatches/' + encodeURIComponent(d.id) + '/export', { headers: { authorization: 'Bearer ' + token }, cache: 'no-store' }); if (!r.ok) throw new Error('파일을 만들지 못했습니다.'); const url = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = url; a.download = d.subject.replace(/[\\/:*?"<>|]/g, ' ') + '.doc'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); } catch (x) { say(x.message, 'error'); } };
  }
  async function compose() {
    const groupIds = [...document.querySelectorAll('[name=sg]:checked')].map(n => n.value);
    say('초안을 만드는 중…');
    try { const r = await api('/dispatches', { method: 'POST', body: JSON.stringify({ org: $('sOrg').value, kind: $('sKind').value, periodLabel: $('sPeriod').value, itemIds: [...state.selected], groupIds }) }); state.current = r.dispatch; renderDispatch(); say('초안을 만들었습니다. 내용을 다듬은 뒤 승인해 주세요.', 'ok'); }
    catch (x) { say((x.data?.problems || [x.message]).join(' / '), 'error'); }
  }
  async function act(path, body = {}) {
    const d = state.current; if (!d) return; say('처리 중…');
    try { const r = await api('/dispatches/' + encodeURIComponent(d.id) + path, { method: 'POST', body: JSON.stringify(body) }); state.current = r.dispatch || d; renderDispatch(); say(r.message || '처리했습니다.', 'ok'); await loadAll(); }
    catch (x) { say(x.message, 'error'); }
  }
  async function saveDraft() { const d = state.current; say('저장 중…'); try { const r = await api('/dispatches/' + encodeURIComponent(d.id), { method: 'PUT', body: JSON.stringify({ subject: $('dSubject').value, body: $('dBody').value }) }); state.current = r.dispatch; renderDispatch(); say(r.gdocSync === 'pushed' ? '초안을 저장했고 구글문서에도 반영했습니다.' : r.gdocSync === 'failed' ? '초안은 저장했지만 구글문서 반영에 실패했습니다.' : '초안을 저장했습니다.', r.gdocSync === 'failed' ? 'error' : 'ok'); } catch (x) { say(x.message, 'error'); } }

  function renderPeople() {
    $('gSel').innerHTML = state.groups.map(g => `<option value="${esc(g.id)}">${esc(g.name)} (${L.org[g.org]} · ${L.channel[g.channel]})</option>`).join('');
    if (state.pGroup) $('gSel').value = state.pGroup;
    const g = state.groups.find(x => x.id === $('gSel').value); state.pGroup = g?.id;
    $('gEmailBox').hidden = g?.channel !== 'email'; $('gSubmitBox').hidden = g?.channel !== 'web_submit';
    if (g?.channel === 'web_submit') { $('gUrl').value = g.submitUrl || ''; $('gContact').value = g.contactEmail || ''; }
    const list = state.recipients.filter(r => r.groupId === g?.id);
    $('rList').innerHTML = list.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td>${r.unsubscribedAt ? '<span class="b warn">수신거부</span>' : '<span class="b ok">수신</span>'}</td><td><small>${esc((r.consentSource === 'subscribe_form' ? '직접 신청 ' : '관리자 등록 ') + String(r.consentAt || '').slice(0, 10))}</small></td><td><button type="button" class="danger" data-rdel="${esc(r.id)}">삭제</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">아직 등록된 사람이 없습니다.</td></tr>';
    document.querySelectorAll('[data-rdel]').forEach(n => n.onclick = async () => { if (!confirm('이 수신자를 삭제할까요?')) return; await api('/recipients/' + encodeURIComponent(n.dataset.rdel), { method: 'DELETE' }); await loadPeople(); say('삭제했습니다.', 'ok'); });
  }
  async function importPeople() {
    if (!$('rConsent').checked) { say('수신 동의를 받은 명단인지 확인해 주세요.', 'error'); return; }
    say('등록 중…');
    try { const r = await api('/recipients/import', { method: 'POST', body: JSON.stringify({ groupId: $('gSel').value, text: $('rText').value, consentConfirmed: true }) }); $('rText').value = ''; await loadPeople(); say(`${r.added}명 등록${r.updated ? `, ${r.updated}명 갱신` : ''}${r.rejected?.length ? `, 인식 못한 줄 ${r.rejected.length}개` : ''}`, 'ok'); }
    catch (x) { say(x.message, 'error'); }
  }
  async function saveGroup() { say('저장 중…'); try { await api('/groups/' + encodeURIComponent($('gSel').value), { method: 'PUT', body: JSON.stringify({ submitUrl: $('gUrl').value, contactEmail: $('gContact').value }) }); await loadGroups(); say('기관 보고 정보를 저장했습니다.', 'ok'); } catch (x) { say(x.message, 'error'); } }

  function renderLog() {
    $('logList').innerHTML = state.dispatches.map(d => `<tr><td>${esc(String(d.createdAt).slice(0, 10))}</td><td>${L.org[d.org]}</td><td><a href="#" data-open="${esc(d.id)}">${esc(d.subject)}</a></td><td>${esc(d.groups.map(g => g.name).join(', '))}</td><td>${L.status[d.status]}${d.sentCount ? ` · ${d.sentCount}명` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">발송 이력이 없습니다.</td></tr>';
    document.querySelectorAll('[data-open]').forEach(n => n.onclick = async e => { e.preventDefault(); const r = await api('/dispatches/' + encodeURIComponent(n.dataset.open)); state.current = r.dispatch; tab('send'); if (r.dispatch.gdoc && r.dispatch.status === 'DRAFT') gdoc('sync'); });
  }

  async function loadItems() { state.items = (await api('/items')).items || []; render(); }
  async function loadGroups() { state.groups = (await api('/groups')).groups || []; render(); }
  async function loadPeople() { state.recipients = (await api('/recipients')).recipients || []; await loadGroups(); }
  async function loadLog() { state.dispatches = (await api('/dispatches')).dispatches || []; render(); }
  async function loadAll() { await Promise.all([loadNews(), loadItems(), loadPeople(), loadLog()]); }
  async function boot() {
    try {
      const s = await handoff(); if (!s?.accessToken) { login(); return; } token = s.accessToken;
      state.me = await api('/me');
      $('who').textContent = `${state.me.email} · ${state.me.roleLabel}`;
      $('mailBadge').textContent = (state.me.orgs || []).map(o => `${L.org[o]} ${state.me.senders?.[o]?.address || '미지정'} ${state.me.senders?.[o]?.ready ? '✓' : '(발송 미연결)'}`).join(' · ');
      document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));
      const LOCK = window.__SOSIK_SITE__;
      if (LOCK) {
        if (!(state.me.sites || []).some(x => x.key === LOCK.key)) { say('이 사이트 소식지를 관리할 권한이 없습니다.', 'error'); document.querySelectorAll('.pane').forEach(p => p.hidden = true); return; }
        state.me.sites = state.me.sites.filter(x => x.key === LOCK.key);
        const nav = document.querySelector('nav.tabs'); if (nav) nav.hidden = true;
        const h = document.querySelector('.top h1'); if (h) h.textContent = LOCK.name + ' 소식지 관리';
        $('nGoBar').hidden = true; $('nBack').href = LOCK.admin; $('nBack').hidden = false;
      }
      $('nGo').innerHTML = '<option value="">사이트를 고르세요</option>' + (state.me.sites || []).map(x => `<option value="${esc(x.slug)}">${esc(x.name)}</option>`).join('');
      $('nGo').onchange = () => { if ($('nGo').value) location.href = '/sosik/' + encodeURIComponent($('nGo').value) + '/admin'; };
      const siteOpts = (state.me.sites || []).map(x => `<option value="${esc(x.key)}">${esc(x.name)}</option>`).join('');
      $('nSite').innerHTML = siteOpts; $('nSiteF').innerHTML = '<option value="">모든 사이트</option>' + siteOpts;
      $('btnConduct').hidden = !state.me.isOperator || !!LOCK; if (LOCK) $('nSiteF').hidden = true; $('btnSiteAi').onclick = siteAiDraft; $('btnConduct').onclick = conductAll; $('btnNManual').onclick = newManual;
      $('nStatus').oninput = renderNews; $('nSiteF').oninput = renderNews; $('btnNSave').onclick = saveNews; $('btnNPublish').onclick = () => decideNews('publish'); $('btnNHold').onclick = () => decideNews('hold');
      $('itemForm').onsubmit = saveItem; $('btnNew').onclick = resetItemForm;
      $('iPhotoFiles').onchange = e => { uploadPhotos(e.target.files).finally(() => { e.target.value = ''; }); }; $('iPhotos').oninput = renderPhotoGrid; $('btnKfmDraft').onclick = kfmDraft; $('btnGdoc').onclick = () => gdoc('push'); $('btnGdocPull').onclick = () => gdoc('pull'); ['q', 'fOrg', 'fKind'].forEach(id => $(id).oninput = renderItems);
      $('sOrg').onchange = renderSend; $('btnCompose').onclick = compose; $('btnSaveDraft').onclick = saveDraft;
      $('btnApprove').onclick = () => confirm('이 내용으로 승인할까요? 승인 후에는 수정할 수 없습니다.') && act('/approve');
      $('btnTest').onclick = () => act('/test'); $('btnSend').onclick = () => confirm('동의한 수신자에게 실제로 발송합니다. 계속할까요?') && act('/send');
      $('btnNewDraft').onclick = () => { state.current = null; renderDispatch(); };
      $('gSel').onchange = () => { state.pGroup = $('gSel').value; renderPeople(); }; $('btnImport').onclick = importPeople; $('btnGroup').onclick = saveGroup;
      $('logout').onclick = () => { sessionStorage.removeItem(SESSION_KEY); location.href = '/sosik'; };
      resetItemForm(); await loadAll(); tab('news'); say('관리 가능', 'ok');
    } catch (x) { say(x.message, 'error'); }
  }
  boot();
}

export function renderAdmin(siteKeyLock = '') {
  const lock = SITES[siteKeyLock] ? SITES[siteKeyLock] : null;
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${lock ? `${lock.name} 소식지 관리` : '소식지 발행센터 관리'} · 에코디</title>
<style>:root{--ink:#14211b;--muted:#5f6d65;--line:#e2e8e4;--bg:#eef2ef;--green:#1d5c42;--green2:#2f7d5a;--gold:#c9a45c;--red:#a43636;--amber:#7a5310;--w:min(1180px,calc(100% - 20px));--shadow:0 1px 2px rgba(20,33,27,.05),0 8px 24px rgba(20,33,27,.07)}*{box-sizing:border-box}
body{margin:0;background:radial-gradient(1200px 400px at 10% -10%,#dfeee5 0,transparent 60%),radial-gradient(900px 380px at 110% -5%,#f3ead6 0,transparent 55%),var(--bg);color:var(--ink);font-family:Pretendard,"Noto Sans KR",system-ui,sans-serif;font-size:14px;-webkit-font-smoothing:antialiased}
.top{position:sticky;top:0;z-index:5;background:rgba(255,255,255,.86);backdrop-filter:saturate(1.4) blur(14px);-webkit-backdrop-filter:saturate(1.4) blur(14px);border-bottom:1px solid rgba(20,33,27,.06)}.top>div,.wrap{width:var(--w);margin:auto}.top>div{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:10px 0;flex-wrap:wrap}
.top h1{font-size:18px;margin:0;letter-spacing:-.03em}.top h1::before{content:"";display:inline-block;width:10px;height:10px;border-radius:3px;background:linear-gradient(135deg,var(--green2),var(--gold));margin-right:8px;vertical-align:1px}.top small{color:var(--muted);font-size:12px}
.tabs{display:flex;gap:4px;flex-wrap:wrap;background:#f1f4f2;border-radius:14px;padding:4px}.tabs button,.tabs .btn{border:0;background:transparent;border-radius:10px;padding:8px 11px}.tabs button.primary{background:#fff;color:var(--green);box-shadow:0 1px 3px rgba(20,33,27,.12)}
button,.btn{appearance:none;border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:11px;padding:9px 13px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-block;transition:transform .08s ease,box-shadow .15s ease}
button:active{transform:translateY(1px)}button.primary,.btn.primary{background:linear-gradient(180deg,var(--green2),var(--green));color:#fff;border-color:var(--green);box-shadow:0 4px 12px rgba(29,92,66,.25)}button.danger{color:var(--red)}button:disabled{opacity:.45;cursor:not-allowed}
.state{width:var(--w);margin:10px auto;min-height:20px;color:var(--muted);font-size:13px}.state[data-type=ok]{color:var(--green)}.state[data-type=error]{color:var(--red)}
.layout{display:grid;grid-template-columns:minmax(0,1fr) 400px;gap:12px;align-items:start}.panel{background:#fff;border:1px solid rgba(20,33,27,.06);border-radius:18px;padding:16px;box-shadow:var(--shadow)}
.bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.bar input,.bar select{border:1px solid var(--line);border-radius:11px;padding:9px;font:inherit;background:#fbfcfb}.bar input{flex:1;min-width:140px}
.row{display:flex;gap:12px;border:1px solid var(--line);border-radius:14px;padding:12px;margin-bottom:8px;background:#fff;transition:box-shadow .15s ease,border-color .15s ease}.row:hover{box-shadow:var(--shadow)}.row.sel{border-color:var(--green2);background:linear-gradient(0deg,#f4faf6,#fff)}.grow{flex:1;min-width:0}
.row h3{margin:4px 0 2px;font-size:15px;letter-spacing:-.02em}.row p{margin:0;color:#465149;font-size:13px}.acts{display:flex;flex-direction:column;gap:6px}.pick input{width:20px;height:20px;margin-top:4px;accent-color:var(--green)}
.row .thumbs{display:flex;gap:6px;margin-top:8px}.row .thumbs img{width:64px;height:64px;object-fit:cover;border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,.15)}
.meta{font-size:12px;color:var(--muted)}.b{display:inline-block;border-radius:999px;background:#edf2ef;padding:2px 8px;font-size:11px;font-weight:700;color:#456}.b.v-public{background:#e3f3ea;color:#1d5c42}.b.v-report{background:#eceffa;color:#3b4f8a}.b.v-private{background:#eee;color:#666}.b.warn{background:#fff3d5;color:var(--amber)}.b.ok{background:#e3f3ea;color:var(--green)}
.f{display:grid;gap:5px;margin-bottom:10px;font-size:12px;font-weight:700;color:var(--muted)}.f input,.f select,.f textarea{border:1px solid var(--line);border-radius:11px;padding:10px;font:inherit;font-size:14px;color:var(--ink);background:#fbfcfb;transition:border-color .15s,box-shadow .15s}.f input:focus,.f select:focus,.f textarea:focus{outline:0;border-color:var(--green2);box-shadow:0 0 0 3px rgba(47,125,90,.15);background:#fff}.f textarea{min-height:80px;resize:vertical}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.check{display:flex;gap:8px;align-items:flex-start;margin:6px 0}.empty{padding:28px 16px;text-align:center;color:var(--muted);background:repeating-linear-gradient(135deg,#fafbfa 0 12px,#f4f7f5 12px 24px);border-radius:14px}
.pick-note{font-weight:800;color:var(--green);margin:0 0 10px;letter-spacing:-.02em}ol,ul{padding-left:20px}.sub{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 0;border-top:1px solid var(--line)}
table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid var(--line);padding:9px 6px;text-align:left;font-size:13px}.note{font-size:12px;color:var(--muted);background:#f6f8f6;border-radius:12px;padding:10px;margin-top:10px}
#dBody{min-height:320px;font-family:inherit;line-height:1.7}.warnlist{color:var(--amber);font-size:13px}
.drop{position:relative;display:grid;place-items:center;gap:4px;border:1.5px dashed #b9cbbf;border-radius:14px;padding:16px;text-align:center;background:#f7faf8;color:var(--muted);cursor:pointer}.drop b{color:var(--green)}.drop input{position:absolute;inset:0;opacity:0;cursor:pointer}
.photo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px;margin:8px 0}.photo-grid figure{position:relative;margin:0;aspect-ratio:1;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.12)}.photo-grid img{width:100%;height:100%;object-fit:cover}.photo-grid button{position:absolute;top:4px;right:4px;padding:2px 7px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;border:0;font-size:12px}
.helper{flex-basis:100%;background:#f6f9f7;border:1px solid var(--line);border-radius:12px;padding:10px;margin-top:6px}.copies{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.copies button{font-weight:500}
.kfm{border-radius:18px;padding:16px;margin-bottom:12px;color:#fff;background:linear-gradient(135deg,#1d5c42 0%,#2f7d5a 55%,#7a6a3a 100%);box-shadow:0 10px 30px rgba(29,92,66,.25)}.kfm h2{margin:0 0 4px;font-size:17px}.kfm p{margin:2px 0;color:#e6f1ea;font-size:13px}.kfm button{margin-top:10px;background:#fff;color:var(--green);border:0}
@media(max-width:900px){.layout{grid-template-columns:1fr}.grid2{grid-template-columns:1fr 1fr}.top>div{padding:8px 0}}
@media(max-width:480px){.grid2{grid-template-columns:1fr}.panel{padding:12px;border-radius:16px}}
</style></head><body>
<header class="top"><div><div><h1>소식지 발행센터 관리</h1><small id="who">권한 확인 중</small> · <small id="mailBadge"></small></div>
<nav class="tabs"><button data-tab="news" class="primary">⓪ 소식지 검토</button><button data-tab="items">① 기록·선택</button><button data-tab="send">② 보내기</button><button data-tab="people">③ 대상·수신자</button><button data-tab="log">④ 발송이력</button><a class="btn" href="/sosik" target="_blank" rel="noopener">공개 화면</a><button id="logout">로그아웃</button></nav></div></header>
<div id="state" class="state">인증 확인 중…</div>
<main class="wrap">
<section class="pane" id="pane-news"><div class="bar" id="nGoBar" style="margin:0 0 10px"><label for="nGo" style="font-weight:700">사이트별 소식지 관리</label><select id="nGo"></select><small>사이트를 고르면 그 사이트 관리자가 보는 화면이 그대로 열립니다.</small></div><a class="btn" id="nBack" hidden style="margin:0 0 10px">← 사이트 관리자 메뉴로</a><div class="kfm"><h2>중앙 AI 지휘 · 사이트별 소식지</h2><p>${WEEKLY_SCHEDULE_LABEL}, 중앙 AI가 각 사이트 AI에게 지난주 소식지 초안을 맡깁니다. 모인 소식이 없는 사이트는 건너뜁니다. 사이트 AI는 사이트 성격에 맞는 어조로 「사이트 공개」 기록만 사용해 씁니다.</p><p>초안은 공개되지 않습니다 — [확인필요]를 채우고 검토한 뒤 「공개」를 눌러야 발행센터에 보입니다.</p>
<div class="bar" style="margin-top:8px"><select id="nSite" aria-label="사이트"></select><button type="button" id="btnSiteAi">사이트 AI 초안 만들기</button><button type="button" id="btnNManual">직접 쓰기</button><button type="button" id="btnConduct" hidden>전체 사이트 한꺼번에</button></div></div>
<div class="layout"><div class="panel"><p class="pick-note" id="nCount"></p><div class="bar"><select id="nStatus"><option value="DRAFT">검토 대기</option><option value="PUBLISHED">공개</option><option value="HELD">보류</option><option value="">전체</option></select><select id="nSiteF"></select><a class="btn" id="nOpen" href="/sosik" target="_blank" rel="noopener">공개 화면 열기</a></div><div id="nList"></div></div>
<aside class="panel" id="nBox" hidden><h2 style="font-size:16px;margin:0 0 6px">소식지 검토 <small id="nHead"></small></h2><p class="note" id="nLink"></p>
<label class="f">제목<input id="nTitle" maxlength="200"></label><label class="f">한 줄 소개<textarea id="nSummary" maxlength="600" style="min-height:56px"></textarea></label>
<label class="f">본문 (## 소제목, • 목록)<textarea id="nBody" style="min-height:320px"></textarea></label><label class="f">사진 주소 (한 줄에 하나, 첫 사진이 표지)<textarea id="nPhotos" style="min-height:60px"></textarea></label>
<div class="bar"><button type="button" id="btnNSave">저장</button><button type="button" class="primary" id="btnNPublish">공개</button><button type="button" id="btnNHold">보류</button></div></aside></div></section>

<section class="pane" id="pane-items" hidden><div class="layout"><div class="panel"><p class="pick-note" id="pickCount"></p>
<div class="bar"><input id="q" type="search" placeholder="제목·내용 검색"><select id="fOrg"><option value="">전체 소속</option><option value="church">교회</option><option value="mission">선교회</option><option value="shared">공동</option></select><select id="fKind"><option value="">전체 종류</option><option value="news">사역소식</option><option value="activity">활동</option><option value="history">이력</option><option value="prayer">기도제목</option></select></div>
<div id="itemList"></div></div>
<aside class="panel"><h2 id="itemTitle" style="font-size:16px;margin:0 0 12px">새 기록</h2><form id="itemForm">
<div class="grid2"><label class="f">소속<select id="iOrg"></select></label><label class="f">종류<select id="iKind"><option value="news">사역소식</option><option value="activity">활동</option><option value="history">이력</option><option value="prayer">기도제목</option></select></label></div>
<div class="grid2"><label class="f">날짜<input id="iDate" type="date" required></label><label class="f">공개 범위<select id="iVis"><option value="public">사이트 공개</option><option value="partners" selected>후원자·동역자만</option><option value="report">기관 보고 전용</option><option value="private">내부 메모</option></select></label></div>
<label class="f">제목<input id="iTitle" required maxlength="200"></label><label class="f">한 줄 요약<textarea id="iSummary" maxlength="2000" style="min-height:56px"></textarea></label>
<label class="f">자세한 내용<textarea id="iBody"></textarea></label><div class="f">사진<label class="drop"><input id="iPhotoFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple><span><b>사진 올리기</b> · 휴대폰 사진을 바로 고르세요 (장당 8MB, 최대 20장)</span></label><div class="photo-grid" id="iPhotoGrid"></div></div><label class="f">사진 주소 (자동 입력 · 직접 붙여넣기 가능)<textarea id="iPhotos" style="min-height:48px" placeholder="https://..."></textarea></label>
<div class="bar"><button class="primary" type="submit">저장</button><button type="button" id="btnNew">새로 쓰기</button></div>
<div class="note">외국인 사역 사진·이름·체류 관련 정보는 기본 「후원자·동역자만」으로 두고, 본인 동의(만 14세 미만은 보호자 동의)가 있을 때만 「사이트 공개」로 바꿔 주세요.</div></form></aside></div></section>

<section class="pane" id="pane-send" hidden><div class="kfm"><h2>한국외국인선교회 본부 격월 보고</h2><p>짝수 달 25~27일에 직전 두 달 소식·기도편지를 에코디교회 이름으로 보냅니다 · 받는 분: 이배영 사무총장</p><p>에코디선교회·에코디교회·에코디 플랫폼 기록과 사진을 모아 초안을 자동으로 만들고, 검토·승인한 뒤에만 보냅니다. 매 짝수 달 20일에 자동으로도 준비됩니다.</p><button type="button" id="btnKfmDraft">이번 보고 초안 자동 작성</button></div><div class="layout"><div class="panel">
<h2 style="font-size:16px;margin:0 0 8px">체크한 소식</h2><ul id="sendPicked"></ul>
<div class="grid2"><label class="f">보내는 곳<select id="sOrg"></select></label><label class="f">종류<select id="sKind"><option value="letter">선교편지</option><option value="report">사역보고</option><option value="prayer">기도요청</option></select></label></div>
<label class="f">기간 표시 (비우면 자동)<input id="sPeriod" placeholder="예: 2026년 11월"></label>
<div class="f">받는 대상</div><div id="sendGroups"></div>
<div class="bar" style="margin-top:10px"><button class="primary" id="btnCompose" type="button">초안 만들기</button><button id="btnNewDraft" type="button">새 발송</button></div></div>
<aside class="panel" id="draftBox" hidden><h2 style="font-size:16px;margin:0 0 6px">발송 초안 <small id="dStatus"></small></h2><p id="dLink" hidden></p><ul class="warnlist" id="dWarn"></ul>
<label class="f">제목<input id="dSubject"></label><label class="f">본문<textarea id="dBody"></textarea></label>
<div class="bar"><button id="btnSaveDraft" type="button">초안 저장</button><button id="btnApprove" class="primary" type="button">승인</button><button id="btnTest" type="button">나에게 테스트 발송</button><button id="btnSend" class="primary" type="button">메일 발송</button><button id="btnExport" type="button">워드 파일 받기</button><button id="btnGdoc" type="button">구글문서로 함께 편집</button><button id="btnGdocPull" type="button" hidden>구글문서 수정 가져오기</button></div><p class="note" id="gdocNote" hidden></p>
<p class="note" id="mailNote" hidden></p>
<div id="dSubmit"></div></aside></div></section>

<section class="pane" id="pane-people" hidden><div class="panel"><label class="f">대상<select id="gSel"></select></label>
<div id="gSubmitBox" hidden><label class="f">받는 메일 (보고서를 메일로 받을 주소, 여러 개는 쉼표로)<input id="gContact" placeholder="본부 담당자 메일"></label><label class="f">웹 제출 페이지 주소 (있을 때만)<input id="gUrl" placeholder="https://"></label><button id="btnGroup" type="button">기관 보고 정보 저장</button></div>
<div id="gEmailBox"><table><thead><tr><th>이름</th><th>이메일</th><th>상태</th><th>동의</th><th></th></tr></thead><tbody id="rList"></tbody></table>
<label class="f" style="margin-top:12px">명단 붙여넣기 (한 줄에 한 명: 이름, 이메일, 전화 — 엑셀에서 복사해도 됩니다)<textarea id="rText" placeholder="홍길동, hong@example.com, 010-0000-0000"></textarea></label>
<label class="check"><input type="checkbox" id="rConsent"> <span>이 명단의 분들께 선교편지 수신 동의를 받았습니다.</span></label><button class="primary" id="btnImport" type="button">명단 등록</button>
<p class="note">공개 신청 페이지: <a href="/sosik/subscribe" target="_blank" rel="noopener">ekodi.kr/sosik/subscribe</a> — 이 주소를 카톡·주보로 안내하면 직접 신청이 됩니다.</p></div></div></section>

<section class="pane" id="pane-log" hidden><div class="panel"><table><thead><tr><th>날짜</th><th>소속</th><th>제목</th><th>대상</th><th>상태</th></tr></thead><tbody id="logList"></tbody></table></div></section>
</main>
<script>var __name=function(f){return f};window.__SOSIK_SITE__=${JSON.stringify(lock ? { key: lock.key, name: lock.name, admin: lock.admin } : null)};(${adminClient.toString()})()</script>
</body></html>`;
}

/* ------------------------------------------------------------------- App ---- */

function json(data, status = 200, method = 'GET', extra = {}) {
  return new Response(method === 'HEAD' ? null : JSON.stringify(data), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra },
  });
}
function html(body, status = 200, method = 'GET', extra = {}) {
  return new Response(method === 'HEAD' ? null : body, {
    status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', ...extra },
  });
}
function same(pathname, base) { const p = pathname.replace(/\/+$/, '') || '/'; return p === base; }
async function readJson(request) { const text = await request.text().catch(() => ''); if (text.length > 400000) return null; try { return JSON.parse(text || '{}'); } catch { return null; } }

const ROLE_LABEL = { operator: '최고운영자', senior_pastor: '담임목회자', pastor: '목회자', staff: '운영 담당', tenant_admin: '선교회 관리자', store_owner: '선교회 관리자' };
const APPROVE_ROLES = new Set(['operator', 'senior_pastor', 'pastor', 'tenant_admin', 'store_owner']);

/**
 * createApp({ store, authenticate, mailer, extraHeaders })
 *  - authenticate(request) → { response } | { data: { userId, email, role, orgs:['church'|'mission'] } }
 *  - mailer: { status(session) → { church:{address,ready,reason}, mission:{…} },
 *             send(session, org, { to, subject, body }) → messageId }
 *    Letters always leave from the dispatch's own organisation account (교회 → 교회 계정, 선교회 → 선교회 계정).
 */
export function createApp({ store, authenticate, authenticateMember = null, mailer = { configured: false }, extraHeaders = {}, churchReports = async () => [], files = null, docs = null, siteSources = null, previewCache = null, clock = () => new Date() }) {
  const J = (data, status = 200, method = 'GET') => json(data, status, method, extraHeaders);
  const H = (body, status = 200, method = 'GET') => html(body, status, method, extraHeaders);

  async function audit(session, action, target, detail = {}) {
    await store.audit({ actorEmail: session?.email || 'public', actorUserId: session?.userId || '', action, target: clean(target, 200), detail: JSON.stringify(detail).slice(0, 2000) });
  }
  function canSee(session, org) { return org === 'shared' || session.orgs.includes(org); }
  async function decorateDispatch(dispatch) {
    const groups = await store.listGroups();
    const byId = Object.fromEntries(groups.map(g => [g.id, g]));
    const deliveries = await store.listDeliveries(dispatch.id);
    const submissions = [...new Set(deliveries.filter(d => d.status === 'SUBMITTED' || (d.status === 'SENT' && String(d.recipientId).startsWith('org:'))).map(d => d.groupId))];
    const doc = store.getDispatchDoc ? await store.getDispatchDoc(dispatch.id).catch(() => null) : null;
    const photos = dispatch.itemIds.length ? [...new Set((await Promise.all(dispatch.itemIds.map(i => store.getItem(i)))).filter(Boolean).flatMap(i => i.photos || []))].slice(0, 20) : [];
    const bodyPhotos = [...String(dispatch.body || '').matchAll(/^사진: (https:\/\/\S+)$/gm)].map(m => m[1]);
    return { ...dispatch, groups: dispatch.groupIds.map(id => byId[id]).filter(Boolean).map(g => ({ ...g, submitProfile: SUBMIT_PROFILES[g.id] || null })), photos: [...new Set([...photos, ...bodyPhotos])].slice(0, 20), submissions, gdoc: doc ? { url: doc.docUrl, syncedAt: doc.syncedAt } : null, gdocAvailable: Boolean(docs) };
  }
  // ---- 웹 초안 ⇄ 구글문서 양방향 연동 (EKODI 공유드라이브, 일반 텍스트) ----
  function docTextFor(d) { return `제목: ${d.subject}\n\n${d.body}`; }
  function parseDocText(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '').split('\n');
    let subject = '';
    if (/^제목:\s*/.test(lines[0] || '')) { subject = lines.shift().replace(/^제목:\s*/, '').trim(); while (lines.length && !lines[0].trim()) lines.shift(); }
    return { subject, body: lines.join('\n').replace(/\s+$/, '') };
  }
  async function pushDoc(dispatch) {
    const link = await store.getDispatchDoc(dispatch.id);
    const out = await docs.upsert({ title: `${dispatch.subject}`, text: docTextFor(dispatch), fileId: link?.docId || '' });
    const row = { dispatchId: dispatch.id, docId: out.id || link?.docId, docUrl: out.webViewLink || link?.docUrl || `https://docs.google.com/document/d/${out.id}/edit`, remoteModified: out.modifiedTime || '', syncedAt: new Date().toISOString() };
    await store.setDispatchDoc(row);
    return row;
  }
  async function pullDoc(dispatch, { force = false } = {}) {
    const link = await store.getDispatchDoc(dispatch.id);
    if (!link) return { pulled: false, reason: 'not_linked' };
    const remote = await docs.exportDoc(link.docId);
    if (!force && remote.modifiedTime && link.remoteModified && remote.modifiedTime <= link.remoteModified) return { pulled: false, reason: 'unchanged', link };
    const parsed = parseDocText(remote.text);
    const subject = clean(parsed.subject || dispatch.subject, 200); const body = clean(parsed.body, 40000);
    if (!body) return { pulled: false, reason: 'empty' };
    const saved = await store.updateDispatch(dispatch.id, { subject, body, updatedAt: new Date().toISOString() });
    const row = { ...link, remoteModified: remote.modifiedTime || link.remoteModified, syncedAt: new Date().toISOString() };
    await store.setDispatchDoc(row);
    return { pulled: true, dispatch: saved, link: row };
  }
  async function pendingEmail(dispatch) {
    const selected = (await store.listGroups()).filter(g => dispatch.groupIds.includes(g.id));
    const groups = selected.filter(g => g.channel === 'email');
    // One letter per person per dispatch, even when the same address sits in several groups.
    const busy = (await store.listDeliveries(dispatch.id)).filter(d => d.status === 'SENT' || d.status === 'SENDING');
    const delivered = new Set(busy.map(d => d.recipientId));
    const deliveredEmail = new Set(busy.map(d => String(d.email || '').toLowerCase()).filter(Boolean));
    const out = []; const seen = new Set();
    for (const group of groups) {
      for (const r of await store.listRecipients(group.id)) {
        if (r.unsubscribedAt || !r.consentAt || delivered.has(r.id) || deliveredEmail.has(r.email) || seen.has(r.email)) continue;
        seen.add(r.email); out.push({ ...r, groupName: group.name });
      }
    }
    // 기관 보고 groups with registered addresses are mailed too (본부 담당자 등).
    for (const group of selected.filter(g => g.channel === 'web_submit')) {
      for (const email of parseEmailList(group.contactEmail).slice(0, MAX_ORG_EMAILS)) {
        const id = `org:${group.id}:${email}`;
        if (delivered.has(id) || seen.has(email) || deliveredEmail.has(email)) continue;
        seen.add(email); out.push({ id, groupId: group.id, email, name: '', groupName: group.name, institutional: true });
      }
    }
    return { groups, recipients: out };
  }
  async function settle(dispatch) {
    const { groups, recipients } = await pendingEmail(dispatch);
    const allGroups = (await store.listGroups()).filter(g => dispatch.groupIds.includes(g.id));
    const deliveries = await store.listDeliveries(dispatch.id);
    const submitted = new Set(deliveries.filter(d => d.status === 'SUBMITTED' || (d.status === 'SENT' && String(d.recipientId).startsWith('org:'))).map(d => d.groupId));
    const webPending = allGroups.filter(g => g.channel === 'web_submit' && !submitted.has(g.id) && !recipients.some(r => r.groupId === g.id));
    const sentCount = deliveries.filter(d => d.status === 'SENT').length;
    const failedCount = deliveries.filter(d => d.status === 'FAILED').length;
    const done = recipients.length === 0 && webPending.length === 0;
    const touched = sentCount > 0 || submitted.size > 0 || (groups.length === 0 && webPending.length === 0 && recipients.length === 0);
    const status = done ? 'SENT' : (touched ? 'PARTIAL' : dispatch.status);
    const now = new Date().toISOString();
    return store.updateDispatch(dispatch.id, { status, sentCount, failedCount, sentAt: done ? now : dispatch.sentAt, updatedAt: now });
  }

  async function senderStatus(session) {
    let status = {};
    try { status = (mailer.status ? await mailer.status(session) : {}) || {}; } catch { status = {}; }
    const out = {};
    // 교회·선교회(편지·보고)와 사이트별 소식지 발송 메일(SENDER_<사이트>) — 메일 허브가 연결·권한을 확인한다.
    for (const org of new Set(['church', 'mission', ...Object.keys(status)])) {
      const v = status[org] || {};
      out[org] = { address: clean(v.address, 200), ready: Boolean(v.ready), reason: clean(v.reason, 200) };
    }
    return out;
  }
  // 사이트 소식지 발송 메일: 그 사이트 전용(SENDER_<사이트>)이 있으면 그것, 교회·선교회는 기관 메일.
  async function siteSender(session, site) {
    const all = await senderStatus(session);
    const key = all[site]?.address ? site : (SITES[site]?.manager === 'church' || SITES[site]?.manager === 'mission' ? SITES[site].manager : site);
    return { key, ...(all[key] || { address: '', ready: false, reason: '보내는 메일 미지정' }) };
  }
  async function siteSubscribers(site) {
    return (await store.listRecipients(newsletterGroupId(site))).filter(r => !r.unsubscribedAt && r.consentAt);
  }
  async function senderFor(session, org) {
    const sender = (await senderStatus(session))[org];
    if (!sender.address) return { error: `${ORGS[org].name} 보내는 메일 계정이 정해지지 않았습니다.` };
    if (!sender.ready) return { error: `${ORGS[org].name} 메일(${sender.address})이 아직 발송 연결되지 않았습니다. ${MAIL_CONNECT_URL} 에서 Gmail 발송 권한을 연결해 주세요.${sender.reason ? ` (${sender.reason})` : ''}` };
    return { sender };
  }

  async function adminApi(request, url) {
    const method = request.method;
    const auth = await authenticate(request, url);
    if (auth.response) return auth.response;
    const s = auth.data;
    const path = url.pathname.slice(ADMIN_API.length).replace(/^\/+/, '').split('/').filter(Boolean).map(decodeURIComponent);
    if (path[0] === 'photos' && method === 'POST') {
      if (!files) return J({ error: '사진 저장소가 아직 연결되지 않았습니다.' }, 503);
      const type = clean(request.headers.get('content-type'), 60).split(';')[0].trim().toLowerCase();
      const ext = PHOTO_TYPES[type];
      if (!ext) return J({ error: 'JPG·PNG·WEBP 사진만 올릴 수 있습니다.' }, 415);
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (!bytes.byteLength || bytes.byteLength > PHOTO_MAX_BYTES) return J({ error: '사진은 8MB 이하만 올릴 수 있습니다.' }, 413);
      if (!photoMagicOk(bytes, type)) return J({ error: '사진 파일 형식을 확인해 주세요.' }, 415);
      const name = `${crypto.randomUUID()}.${ext}`;
      await files.put(`${PHOTO_PREFIX}${name}`, bytes, { httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' }, customMetadata: { uploadedBy: s.email } });
      await audit(s, 'sosik.photo.upload', name, { type, bytes: bytes.byteLength });
      return J({ ok: true, url: `${new URL(request.url).origin}${PHOTO_PATH}/${name}` }, 201);
    }
    if (path[0] === 'kfm-draft' && method === 'POST') {
      if (!s.orgs.includes('church')) return J({ error: '에코디교회 권한이 필요합니다.' }, 403);
      const out = await createKfmDraft({ store, actor: s.email, churchReports });
      await audit(s, 'sosik.kfm.draft', out.dispatch.id, { created: out.created, period: out.period.label });
      return J({ ok: true, created: out.created, period: out.period, dispatch: await decorateDispatch(out.dispatch) }, out.created ? 201 : 200);
    }
    const [res, id, action] = path;

    if (res === 'newsletters') {
      const mine = n => canManageSite(s, n.site);
      if (!id && method === 'GET') {
        const only = siteKey(url.searchParams.get('site'));
        const list = (await store.listNewsletters()).filter(n => mine(n) && (!only || n.site === only));
        if (!only) return J({ newsletters: list });
        // 사이트 화면: 호마다 발송 수와 공개 주소를 붙인다.
        const out = [];
        for (const n of list.slice(0, 60)) out.push({ ...n, issuePath: issuePath(n), sentCount: (await store.listDeliveries(n.id)).filter(d => d.status === 'SENT').length });
        return J({ newsletters: out });
      }
      if (id === 'conduct' && method === 'POST') {
        if (s.role !== 'operator') return J({ error: '전체 사이트 지휘는 최고관리자만 할 수 있습니다.' }, 403);
        const out = await conductNewsletterDrafts({ store, actor: `central-ai:${s.email}`, sources: siteSources });
        await audit(s, 'sosik.newsletter.conduct', out.period.label, { results: out.results.map(r => `${r.site}:${r.created ? 'new' : (r.error || 'exists')}`).join(',') });
        return J({ ok: true, ...out });
      }
      if (id === 'draft' && method === 'POST') {
        const body = await readJson(request) || {};
        const site = siteKey(body.site); if (!site) return J({ error: '사이트를 골라 주세요.' }, 400);
        if (!canManageSite(s, site)) return J({ error: '이 사이트 소식지를 관리할 권한이 없습니다.' }, 403);
        // 관리자가 지금 누르면 이번 주(월~오늘) 초안. 손대지 않은 자동 초안이면 최신 출처로 새로 고친다.
        const out = await createSiteNewsletterDraft({ store, site, now: clock(), actor: s.email, sources: siteSources, current: body.current !== false });
        await audit(s, 'sosik.newsletter.ai_draft', out.newsletter.id, { site, created: out.created, refreshed: Boolean(out.refreshed), period: out.period.label });
        const message = out.created ? `${out.period.label} 초안을 만들었습니다 (소식 ${out.itemCount}건).` : out.refreshed ? `${out.period.label} 초안을 최신 소식으로 다시 만들었습니다 (소식 ${out.itemCount}건).` : `${out.period.label} 초안은 이미 검토 중이라 그대로 두었습니다.`;
        return J({ ok: true, created: out.created, refreshed: Boolean(out.refreshed), period: out.period, newsletter: out.newsletter, message }, out.created ? 201 : 200);
      }
      if (!id && method === 'POST') {
        const body = await readJson(request) || {};
        const site = siteKey(body.site); if (!site) return J({ error: '사이트를 골라 주세요.' }, 400);
        if (!canManageSite(s, site)) return J({ error: '이 사이트 소식지를 관리할 권한이 없습니다.' }, 403);
        const data = normalizeNewsletter(body);
        const now = new Date().toISOString();
        const n = await store.createNewsletter({ id: newId('nl'), site, periodLabel: clean(body.periodLabel, 40) || weekPeriod(clock(), { current: true }).label, ...data, title: data.title || `${SITES[site].name} 소식지`, status: 'DRAFT', source: 'manual', aiProfile: '', createdAt: now, updatedAt: now, createdBy: s.email, reviewedAt: '', reviewedBy: '', publishedAt: '' });
        await audit(s, 'sosik.newsletter.create', n.id, { site });
        return J({ ok: true, newsletter: n }, 201);
      }
      const n = id ? await store.getNewsletter(id) : null;
      if (!n || !mine(n)) return J({ error: '소식지를 찾을 수 없습니다.' }, 404);
      if (!action && method === 'GET') return J({ newsletter: n });
      if (!action && method === 'PUT') {
        const body = await readJson(request); if (!body) return J({ error: '내용을 확인해 주세요.' }, 400);
        const data = normalizeNewsletter(body, n); if (!data.title) return J({ error: '제목은 필수입니다.' }, 400);
        const saved = await store.updateNewsletter(n.id, { ...data, updatedAt: new Date().toISOString() });
        await audit(s, 'sosik.newsletter.update', n.id, { status: n.status });
        return J({ ok: true, newsletter: saved });
      }
      if ((action === 'publish' || action === 'hold') && method === 'POST') {
        if (!APPROVE_ROLES.has(s.role)) return J({ error: '공개 여부는 승인 권한이 있는 관리자가 정합니다.' }, 403);
        const now = new Date().toISOString();
        if (action === 'publish' && /\[확인필요/.test(n.body + n.summary)) return J({ error: '[확인필요] 표시를 모두 채우거나 지운 뒤 공개해 주세요.' }, 409);
        const patch = action === 'publish' ? { status: 'PUBLISHED', publishedAt: n.publishedAt || now } : { status: 'HELD' };
        const saved = await store.updateNewsletter(n.id, { ...patch, reviewedAt: now, reviewedBy: s.email, updatedAt: now });
        await audit(s, `sosik.newsletter.${action}`, n.id, { site: n.site });
        return J({ ok: true, newsletter: saved, message: action === 'publish' ? '공개했습니다. 그 사이트 소식지 메뉴에 바로 보입니다.' : '보류했습니다. 공개 화면에는 보이지 않습니다.' });
      }
      // 구독자 메일: 사이트 발송 메일(메일 허브 연결·권한)로 보낸다. 테스트는 로그인한 본인에게만.
      if ((action === 'test' || action === 'send') && method === 'POST') {
        const sender = await siteSender(s, n.site);
        if (!sender.address) return J({ error: `${SITES[n.site].name} 소식지를 보낼 메일 계정이 아직 정해지지 않았습니다.`, connectUrl: MAIL_CONNECT_URL }, 409);
        if (!sender.ready) return J({ error: `발송 메일(${sender.address})이 아직 발송 연결되지 않았습니다. 에코디 메일 관리에서 Gmail 발송 권한을 연결해 주세요.${sender.reason ? ` (${sender.reason})` : ''}`, connectUrl: MAIL_CONNECT_URL }, 409);
        const issueUrl = `${url.origin}${issuePath(n)}`;
        if (action === 'test') {
          const messageId = await mailer.send(s, sender.key, { to: s.email, subject: `[테스트] ${n.title}`, body: newsletterMailBody(n, { name: '', unsubToken: '' }, { origin: url.origin, issueUrl: n.status === 'PUBLISHED' ? issueUrl : '' }) });
          await audit(s, 'sosik.newsletter.test', n.id, { to: s.email, from: sender.address, messageId });
          return J({ ok: true, newsletter: n, message: `${sender.address} 계정으로 ${s.email}에 테스트 메일을 보냈습니다.` });
        }
        if (!APPROVE_ROLES.has(s.role)) return J({ error: '발송 권한이 없습니다.' }, 403);
        if (n.status !== 'PUBLISHED') return J({ error: '공개한 소식지만 구독자에게 보낼 수 있습니다.' }, 409);
        const done = await store.listDeliveries(n.id);
        const busy = new Set(done.filter(d => d.status === 'SENT' || d.status === 'SENDING').map(d => d.recipientId));
        const pending = (await siteSubscribers(n.site)).filter(r => !busy.has(r.id));
        const batch = pending.slice(0, SEND_BATCH);
        let sentNow = 0; let failedNow = 0;
        for (const r of batch) {
          const claimed = await store.claimDelivery({ id: newId('dlv'), dispatchId: n.id, groupId: newsletterGroupId(n.site), recipientId: r.id, email: r.email });
          if (!claimed) continue;
          try {
            const messageId = await mailer.send(s, sender.key, { to: r.email, subject: n.title, body: newsletterMailBody(n, r, { origin: url.origin, issueUrl, unsubscribePath: UNSUBSCRIBE_PATH }) });
            await store.finishDelivery(claimed, { status: 'SENT', messageId }); sentNow++;
          } catch (error) {
            await store.finishDelivery(claimed, { status: 'FAILED', error: clean(error?.message, 500) }); failedNow++;
          }
        }
        const remaining = pending.length - batch.length;
        await audit(s, 'sosik.newsletter.send', n.id, { site: n.site, from: sender.address, sentNow, failedNow, remaining });
        const message = !pending.length ? '이미 모든 구독자에게 보냈습니다.' : `${sender.address}에서 ${sentNow}명에게 보냈습니다${failedNow ? `, ${failedNow}명 실패` : ''}${remaining > 0 ? `. 남은 ${remaining}명은 「구독자에게 발송」을 한 번 더 눌러 주세요.` : '.'}`;
        return J({ ok: true, newsletter: n, sentNow, failedNow, remaining, message });
      }
      return J({ error: 'not_found' }, 404);
    }

    // 사이트 「소식지 관리」 머리: 구독자 수·발송 메일 연결·자동 초안 일정.
    if (res === 'site-status' && method === 'GET') {
      const site = siteKey(url.searchParams.get('site'));
      if (!site) return J({ error: '사이트를 확인할 수 없습니다.' }, 400);
      if (!canManageSite(s, site)) return J({ error: '이 사이트 소식지를 관리할 권한이 없습니다.' }, 403);
      const sender = await siteSender(s, site);
      return J({ ok: true, site, siteName: SITES[site].name, subscribers: (await siteSubscribers(site)).length, sender: { address: sender.address, ready: sender.ready, reason: sender.reason }, connectUrl: MAIL_CONNECT_URL, schedule: WEEKLY_SCHEDULE_LABEL, canApprove: APPROVE_ROLES.has(s.role), hasSources: hasSiteSources(site) });
    }

    if (res === 'me' && method === 'GET') {
      const senders = await senderStatus(s);
      return J({ ok: true, email: s.email, role: s.role, roleLabel: ROLE_LABEL[s.role] || s.role, orgs: s.orgs, canApprove: APPROVE_ROLES.has(s.role), isOperator: s.role === 'operator', sites: Object.values(SITES).filter(x => canManageSite(s, x.key)).map(x => ({ key: x.key, slug: x.slug, name: x.name, ai: x.ai.role })), senders, mail: s.orgs.some(o => senders[o]?.ready), connectUrl: MAIL_CONNECT_URL });
    }

    if (res === 'items') {
      if (!id && method === 'GET') {
        const items = (await store.listItems()).filter(i => i.status !== 'archived' && canSee(s, i.org));
        const sent = alreadySentMap(await store.listDispatches(500), (await store.listGroups()).map(g => g.id));
        return J({ items: items.map(i => ({ ...i, sentCount: sent[i.id]?.length || 0 })) });
      }
      if (!id && method === 'POST') {
        const body = await readJson(request); if (!body) return J({ error: '내용을 확인해 주세요.' }, 400);
        const item = normalizeItem(body); if (!item.title) return J({ error: '제목은 필수입니다.' }, 400);
        if (!canSee(s, item.org)) return J({ error: '이 소속에 기록할 권한이 없습니다.' }, 403);
        const now = new Date().toISOString();
        const saved = await store.createItem({ id: newId('item'), ...item, createdAt: now, updatedAt: now, createdBy: s.email, updatedBy: s.email });
        await audit(s, 'sosik.item.create', saved.id, { org: item.org, visibility: item.visibility });
        return J({ ok: true, item: saved }, 201);
      }
      if (id) {
        const current = await store.getItem(id);
        if (!current || !canSee(s, current.org)) return J({ error: '기록을 찾을 수 없습니다.' }, 404);
        if (method === 'PUT') {
          const body = await readJson(request); if (!body) return J({ error: '내용을 확인해 주세요.' }, 400);
          const item = normalizeItem(body, current); if (!item.title) return J({ error: '제목은 필수입니다.' }, 400);
          if (!canSee(s, item.org)) return J({ error: '이 소속으로 옮길 권한이 없습니다.' }, 403);
          const saved = await store.updateItem(id, { ...item, updatedAt: new Date().toISOString(), updatedBy: s.email });
          await audit(s, 'sosik.item.update', id, { org: item.org, visibility: item.visibility });
          return J({ ok: true, item: saved });
        }
        if (method === 'DELETE') {
          await store.updateItem(id, { status: 'archived', updatedAt: new Date().toISOString(), updatedBy: s.email });
          await audit(s, 'sosik.item.archive', id, { title: current.title });
          return J({ ok: true });
        }
      }
    }

    if (res === 'groups') {
      if (!id && method === 'GET') {
        const groups = (await store.listGroups()).filter(g => canSee(s, g.org));
        const recipients = await store.listRecipients();
        return J({ groups: groups.map(g => ({ ...g, activeCount: g.channel === 'web_submit' ? parseEmailList(g.contactEmail).length : recipients.filter(r => r.groupId === g.id && !r.unsubscribedAt && r.consentAt).length })) });
      }
      if (id && method === 'PUT') {
        if (!APPROVE_ROLES.has(s.role)) return J({ error: '대상 정보를 바꿀 권한이 없습니다.' }, 403);
        const group = await store.getGroup(id); if (!group || !canSee(s, group.org)) return J({ error: '대상을 찾을 수 없습니다.' }, 404);
        const body = await readJson(request) || {};
        const emails = parseEmailList(clean(body.contactEmail, 2000));
        if (emails.length > MAX_ORG_EMAILS) return J({ error: `받는 메일은 ${MAX_ORG_EMAILS}개까지 등록할 수 있습니다.` }, 400);
        const badEmail = emails.find(e => !isEmail(e));
        if (badEmail) return J({ error: `메일 주소 형식을 확인해 주세요: ${badEmail}` }, 400);
        const contactEmail = emails.join(', ');
        const submitUrl = body.submitUrl === undefined ? group.submitUrl : safeUrl(body.submitUrl);
        if (clean(body.submitUrl) && !submitUrl) return J({ error: '제출 주소는 https://로 시작해야 합니다.' }, 400);
        const saved = await store.updateGroup(id, { submitUrl, contactEmail, updatedAt: new Date().toISOString() });
        await audit(s, 'sosik.group.update', id, { submitUrl });
        return J({ ok: true, group: saved });
      }
    }

    if (res === 'recipients') {
      const groups = await store.listGroups();
      const visible = new Set(groups.filter(g => canSee(s, g.org)).map(g => g.id));
      if (!id && method === 'GET') return J({ recipients: (await store.listRecipients()).filter(r => visible.has(r.groupId)) });
      if (id === 'import' && method === 'POST') {
        const body = await readJson(request); if (!body) return J({ error: '명단을 확인해 주세요.' }, 400);
        const group = groups.find(g => g.id === body.groupId);
        if (!group || !visible.has(group.id) || group.channel !== 'email') return J({ error: '메일 대상을 선택해 주세요.' }, 400);
        if (body.consentConfirmed !== true) return J({ error: '수신 동의 확인이 필요합니다.' }, 400);
        const { rows, rejected } = parseRecipientCsv(body.text);
        if (rows.length > 2000) return J({ error: '한 번에 2000명까지 등록할 수 있습니다.' }, 400);
        let added = 0; let updated = 0;
        for (const row of rows) {
          const result = await store.upsertRecipient({ groupId: group.id, ...row, consentSource: 'admin_import', consentBy: s.email });
          result.created ? added++ : updated++;
        }
        await audit(s, 'sosik.recipient.import', group.id, { added, updated, rejected: rejected.length });
        return J({ ok: true, added, updated, rejected });
      }
      if (id && method === 'DELETE') {
        const r = await store.getRecipient(id); if (!r || !visible.has(r.groupId)) return J({ error: '수신자를 찾을 수 없습니다.' }, 404);
        await store.deleteRecipient(id); await audit(s, 'sosik.recipient.delete', r.groupId, { email: r.email });
        return J({ ok: true });
      }
    }

    if (res === 'dispatches') {
      if (!id && method === 'GET') {
        const list = (await store.listDispatches(200)).filter(d => canSee(s, d.org));
        return J({ dispatches: await Promise.all(list.map(decorateDispatch)) });
      }
      if (!id && method === 'POST') {
        const body = await readJson(request); if (!body) return J({ error: '내용을 확인해 주세요.' }, 400);
        const org = clean(body.org, 20); const kind = pick(DISPATCH_KINDS, body.kind, 'letter');
        if (!s.orgs.includes(org)) return J({ error: '이 소속으로 보낼 권한이 없습니다.', problems: ['이 소속으로 보낼 권한이 없습니다.'] }, 403);
        const itemIds = [...new Set((Array.isArray(body.itemIds) ? body.itemIds : []).map(v => clean(v, 120)))].slice(0, 100);
        const groupIds = [...new Set((Array.isArray(body.groupIds) ? body.groupIds : []).map(v => clean(v, 120)))].slice(0, 20);
        const items = (await Promise.all(itemIds.map(i => store.getItem(i)))).filter(Boolean);
        const allGroups = await store.listGroups();
        const groups = groupIds.map(g => allGroups.find(x => x.id === g)).filter(g => g && g.active);
        const check = checkSelection({ org, items, groups });
        if (items.length !== itemIds.length) check.problems.push('찾을 수 없는 소식이 섞여 있습니다.');
        if (groups.length !== groupIds.length) check.problems.push('사용할 수 없는 대상이 섞여 있습니다.');
        if (check.problems.length) return J({ error: '선택한 내용을 확인해 주세요.', problems: check.problems }, 400);
        const draft = composeDraft({ org, kind, items, periodLabel: body.periodLabel });
        const sent = alreadySentMap(await store.listDispatches(500), groupIds);
        const warnings = items.filter(i => sent[i.id]).map(i => `「${i.title}」은(는) 같은 대상에게 이미 보낸 적이 있습니다.`);
        const now = new Date().toISOString();
        const dispatch = await store.createDispatch({ id: newId('send'), org, kind, subject: draft.subject, body: draft.body, periodLabel: draft.periodLabel, itemIds, groupIds, status: 'DRAFT', sentCount: 0, failedCount: 0, createdAt: now, updatedAt: now, createdBy: s.email, approvedAt: '', approvedBy: '', sentAt: '' });
        await audit(s, 'sosik.dispatch.create', dispatch.id, { org, kind, items: itemIds.length, groups: groupIds });
        return J({ ok: true, dispatch: { ...(await decorateDispatch(dispatch)), alreadySent: warnings } }, 201);
      }
      if (id) {
        const dispatch = await store.getDispatch(id);
        if (!dispatch || !canSee(s, dispatch.org)) return J({ error: '발송을 찾을 수 없습니다.' }, 404);
        if (!action && method === 'GET') return J({ dispatch: await decorateDispatch(dispatch) });
        if (!action && method === 'PUT') {
          if (dispatch.status !== 'DRAFT') return J({ error: '승인된 발송은 수정할 수 없습니다. 새 발송을 만들어 주세요.' }, 409);
          const body = await readJson(request) || {};
          const subject = clean(body.subject ?? dispatch.subject, 200); const text = clean(body.body ?? dispatch.body, 40000);
          if (!subject || !text) return J({ error: '제목과 본문을 입력해 주세요.' }, 400);
          const saved = await store.updateDispatch(id, { subject, body: text, updatedAt: new Date().toISOString() });
          await audit(s, 'sosik.dispatch.update', id);
          let gdocSync = null;
          if (docs && store.getDispatchDoc && await store.getDispatchDoc(id)) { try { await pushDoc(saved); gdocSync = 'pushed'; } catch (e) { gdocSync = 'failed'; } }
          return J({ ok: true, gdocSync, dispatch: await decorateDispatch(saved) });
        }
        if (action === 'gdoc' && method === 'POST') {
          if (!docs || !store.getDispatchDoc) return J({ error: '구글문서 연동이 아직 연결되지 않았습니다.' }, 503);
          if (dispatch.status !== 'DRAFT') return J({ error: '승인된 발송은 구글문서와 동기화하지 않습니다.' }, 409);
          const mode = clean(url.searchParams.get('mode'), 10) || 'push';
          try {
            if (mode === 'pull' || mode === 'sync') {
              const out = await pullDoc(dispatch, { force: mode === 'pull' });
              await audit(s, 'sosik.dispatch.gdoc.pull', id, { pulled: out.pulled, reason: out.reason || '' });
              return J({ ok: true, pulled: out.pulled, reason: out.reason || '', dispatch: await decorateDispatch(out.dispatch || dispatch) });
            }
            const link = await pushDoc(dispatch);
            await audit(s, 'sosik.dispatch.gdoc.push', id);
            return J({ ok: true, url: link.docUrl, dispatch: await decorateDispatch(dispatch) });
          } catch (e) { return J({ error: `구글문서 연동에 실패했습니다. (${clean(e?.message, 80)})` }, 502); }
        }
        if (action === 'approve' && method === 'POST') {
          if (!APPROVE_ROLES.has(s.role)) return J({ error: '승인 권한이 없습니다.' }, 403);
          if (dispatch.status !== 'DRAFT') return J({ error: '이미 승인된 발송입니다.' }, 409);
          const now = new Date().toISOString();
          let saved = await store.updateDispatch(id, { status: 'APPROVED', approvedAt: now, approvedBy: s.email, updatedAt: now });
          // A site-only dispatch has nothing left to deliver: public items are already on the site.
          const groups = (await store.listGroups()).filter(g => dispatch.groupIds.includes(g.id));
          if (groups.every(g => g.channel === 'site')) saved = await settle(saved);
          await audit(s, 'sosik.dispatch.approve', id);
          return J({ ok: true, message: '승인했습니다. 메일 발송 또는 제출을 진행해 주세요.', dispatch: await decorateDispatch(saved) });
        }
        if (action === 'test' && method === 'POST') {
          const from = await senderFor(s, dispatch.org);
          if (from.error) return J({ error: from.error, connectUrl: MAIL_CONNECT_URL }, 409);
          const messageId = await mailer.send(s, dispatch.org, { to: s.email, subject: `[테스트] ${dispatch.subject}`, body: letterForRecipient(dispatch, { name: '', unsubToken: 'test', groupName: '테스트' }, url.origin) });
          await audit(s, 'sosik.dispatch.test', id, { to: s.email, from: from.sender.address, messageId });
          return J({ ok: true, message: `${from.sender.address} 계정으로 ${s.email}에 테스트 메일을 보냈습니다.`, dispatch: await decorateDispatch(dispatch) });
        }
        if (action === 'send' && method === 'POST') {
          if (!APPROVE_ROLES.has(s.role)) return J({ error: '발송 권한이 없습니다.' }, 403);
          if (!['APPROVED', 'PARTIAL'].includes(dispatch.status)) return J({ error: '승인된 발송만 보낼 수 있습니다.' }, 409);
          const from = await senderFor(s, dispatch.org);
          if (from.error) return J({ error: from.error, connectUrl: MAIL_CONNECT_URL }, 409);
          const { recipients } = await pendingEmail(dispatch);
          const batch = recipients.slice(0, SEND_BATCH);
          let sentNow = 0; let failedNow = 0;
          for (const r of batch) {
            const claimed = await store.claimDelivery({ id: newId('dlv'), dispatchId: id, groupId: r.groupId, recipientId: r.id, email: r.email });
            if (!claimed) continue;
            try {
              const messageId = await mailer.send(s, dispatch.org, { to: r.email, subject: dispatch.subject, body: letterForRecipient(dispatch, r, url.origin) });
              await store.finishDelivery(claimed, { status: 'SENT', messageId }); sentNow++;
            } catch (error) {
              await store.finishDelivery(claimed, { status: 'FAILED', error: clean(error?.message, 500) }); failedNow++;
            }
          }
          const saved = await settle(dispatch);
          await audit(s, 'sosik.dispatch.send', id, { from: from.sender.address, sentNow, failedNow, remaining: recipients.length - batch.length });
          const remaining = recipients.length - batch.length;
          return J({ ok: true, sentNow, failedNow, remaining, message: `${from.sender.address}에서 ${sentNow}곳에 보냈습니다${failedNow ? `, ${failedNow}명 실패` : ''}${remaining > 0 ? `. 남은 ${remaining}명은 「메일 발송」을 한 번 더 눌러 주세요.` : '.'}`, dispatch: await decorateDispatch(saved) });
        }
        if (action === 'submitted' && method === 'POST') {
          if (!['APPROVED', 'PARTIAL', 'SENT'].includes(dispatch.status)) return J({ error: '승인 후 제출 기록을 남길 수 있습니다.' }, 409);
          const body = await readJson(request) || {};
          const group = (await store.listGroups()).find(g => g.id === body.groupId && dispatch.groupIds.includes(g.id) && g.channel === 'web_submit');
          if (!group) return J({ error: '제출 대상을 확인해 주세요.' }, 400);
          await store.recordSubmission({ id: newId('dlv'), dispatchId: id, groupId: group.id, note: clean(body.note, 500), actor: s.email });
          const saved = await settle(dispatch);
          await audit(s, 'sosik.dispatch.submitted', id, { group: group.id });
          return J({ ok: true, message: `「${group.name}」 제출을 기록했습니다.`, dispatch: await decorateDispatch(saved) });
        }
        if (action === 'export' && method === 'GET') {
          return new Response(renderWordExport(dispatch), { headers: { 'content-type': 'application/msword; charset=utf-8', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(dispatch.subject.replace(/[\\/:*?"<>|]/g, ' ') + '.doc')}`, 'cache-control': 'no-store', ...extraHeaders } });
        }
      }
    }
    return J({ error: '허용되지 않은 요청입니다.' }, 405, method);
  }

  async function publicApi(request, url) {
    const method = request.method;
    const sub = url.pathname.slice(PUBLIC_API.length).replace(/^\/+/, '');
    if (sub === 'feed' && (method === 'GET' || method === 'HEAD')) {
      const org = ['church', 'mission'].includes(url.searchParams.get('org')) ? url.searchParams.get('org') : '';
      const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit')) || 20));
      const items = (await store.listItems()).filter(i => i.visibility === 'public' && i.status !== 'archived' && (!org || orgCompatible(i.org, org))).slice(0, limit)
        .map(i => ({ id: i.id, org: i.org, kind: i.kind, eventDate: i.eventDate, title: i.title, summary: i.summary, photos: i.photos }));
      return json({ items }, 200, method, { ...extraHeaders, 'access-control-allow-origin': 'https://ekodi.kr', 'cache-control': 'public, max-age=120' });
    }
    if (sub === 'newsletters' && (method === 'GET' || method === 'HEAD')) {
      const site = siteKey(url.searchParams.get('site'));
      const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit')) || 20));
      const newsletters = (await store.listNewsletters()).filter(n => n.status === 'PUBLISHED' && (!site || n.site === site)).slice(0, limit)
        .map(n => ({ id: n.id, site: n.site, siteName: SITES[n.site]?.name || '', periodLabel: n.periodLabel, title: n.title, summary: n.summary, cover: n.photos?.[0] || '', publishedAt: n.publishedAt, url: `https://ekodi.kr${issuePath(n)}` }));
      return json({ newsletters }, 200, method, { ...extraHeaders, 'access-control-allow-origin': 'https://ekodi.kr', 'cache-control': 'public, max-age=120' });
    }
    // 이번 주 자동 초안 미리보기(저장하지 않음). 공개 출처만 모으므로 공개해도 된다 — 30분 캐시.
    if (sub === 'preview' && (method === 'GET' || method === 'HEAD')) {
      const site = siteKey(url.searchParams.get('site'));
      if (!site) return J({ error: '사이트를 확인할 수 없습니다.' }, 400);
      const key = new Request(`https://ekodi.kr${PUBLIC_API}/preview?site=${site}`);
      const hit = previewCache ? await previewCache.match(key).catch(() => null) : null;
      if (hit) return hit;
      // 주간 호수는 앱 시계(clock)로 정한다 — 운영은 현재 시각, 테스트는 고정 시각(주가 바뀌어도 같은 결과).
      const period = weekPeriod(clock(), { current: true });
      const collected = siteSources && hasSiteSources(site) ? await siteSources(site, period).catch(() => null) : null;
      const items = (await store.listItems()).filter(i => i.visibility === 'public');
      const draft = composeWeeklyNewsletter({ site, period, items, sources: collected });
      const out = json({ ok: true, site, period: { label: period.label, from: period.from, to: period.to }, sourcesReached: collected ? `${collected.reached}/${collected.total}` : (hasSiteSources(site) ? '0' : 'none'), itemCount: draft.itemCount, title: draft.title, summary: draft.summary, body: draft.body }, 200, method, { ...extraHeaders, 'cache-control': 'public, max-age=1800' });
      if (previewCache && method === 'GET') await previewCache.put(key, out.clone()).catch(() => {});
      return out;
    }
    // 마이페이지 '내 소식지 설정': 로그인한 본인 메일로 그 사이트 소식지만 켜고 끈다.
    if (sub === 'my' && (method === 'GET' || method === 'PUT')) {
      const site = siteKey(url.searchParams.get('site'));
      if (!site) return J({ error: '사이트를 확인할 수 없습니다.' }, 400);
      const who = authenticateMember ? await authenticateMember(request) : null;
      if (!who?.email) return J({ error: '로그인이 필요합니다.' }, 401);
      const groupId = newsletterGroupId(site); const email = String(who.email).toLowerCase();
      const find = async () => (await store.listRecipients(groupId)).find(r => r.email === email) || null;
      if (method === 'PUT') {
        const body = await readJson(request) || {};
        if (body.subscribed === true) await store.upsertRecipient({ groupId, name: '', email, phone: '', consentSource: 'my_page', consentBy: email });
        else { const r = await find(); if (r && !r.unsubscribedAt) await store.updateRecipient(r.id, { unsubscribedAt: new Date().toISOString() }); }
        await audit(null, body.subscribed === true ? 'sosik.my.subscribe' : 'sosik.my.unsubscribe', groupId, {});
      }
      const r = await find();
      const subscribed = Boolean(r && !r.unsubscribedAt);
      // 마이페이지 「소식지」 탭(2026-12-19 소유자 지시): 신청 전이면 받기 신청, 신청했으면 받은 소식지 목록.
      // 「받음」은 이 메일 주소로 실제 발송(SENT)된 기록만 — 추정하지 않는다. 발행본은 최근 12호까지.
      const issues = (await store.listNewsletters()).filter(n => n.status === 'PUBLISHED' && n.site === site).slice(0, 12);
      const newsletters = [];
      for (const n of issues) {
        const delivered = r ? (await store.listDeliveries(n.id)).find(d => d.email === email && d.status === 'SENT') : null;
        newsletters.push({ id: n.id, periodLabel: n.periodLabel || '', title: n.title, summary: n.summary || '', publishedAt: n.publishedAt || '',
          url: `https://ekodi.kr${issuePath(n)}`, received: Boolean(delivered), receivedAt: delivered ? String(delivered.updatedAt || delivered.createdAt || '') : '' });
      }
      return J({ ok: true, site, siteName: SITES[site].name, email, subscribed, since: subscribed ? String(r.consentAt || r.createdAt || '') : '', newsletters });
    }
    if (sub === 'subscribe' && method === 'POST') {
      const body = await readJson(request); if (!body) return J({ error: '입력 내용을 확인해 주세요.' }, 400);
      if (clean(body.website)) return J({ ok: true }); // honeypot: pretend success
      const email = clean(body.email, 200).toLowerCase();
      if (!isEmail(email)) return J({ error: '이메일 주소를 확인해 주세요.' }, 400);
      if (body.consent !== true) return J({ error: '개인정보 수집·이용 동의가 필요합니다.' }, 400);
      const groups = (await store.listGroups()).filter(g => g.channel === 'email' && g.publicSubscribe && g.active);
      const chosen = [...new Set(Array.isArray(body.groups) ? body.groups : [])].map(id => groups.find(g => g.id === id)).filter(Boolean);
      if (!chosen.length) return J({ error: '받을 소식을 하나 이상 골라 주세요.' }, 400);
      for (const group of chosen) await store.upsertRecipient({ groupId: group.id, name: clean(body.name, 80), email, phone: '', consentSource: 'subscribe_form', consentBy: email });
      await audit(null, 'sosik.subscribe', chosen.map(g => g.id).join(','), {});
      return J({ ok: true, message: '신청이 정상적으로 접수되었습니다.' });
    }
    if (sub === 'unsubscribe' && method === 'POST') {
      const body = await readJson(request) || {};
      const r = await store.getRecipientByToken(clean(body.token, 200));
      if (!r) return J({ error: '링크가 올바르지 않습니다.' }, 404);
      if (!r.unsubscribedAt) await store.updateRecipient(r.id, { unsubscribedAt: new Date().toISOString() });
      await audit(null, 'sosik.unsubscribe', r.groupId, {});
      return J({ ok: true, message: '수신거부가 정상적으로 처리되었습니다.' });
    }
    return J({ error: 'not_found' }, 404, method);
  }

  return async function handle(request) {
    const url = new URL(request.url);
    const method = request.method;
    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': 'https://ekodi.kr', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS', 'access-control-allow-headers': 'authorization,content-type', ...extraHeaders } });
    if (url.pathname === ADMIN_API || url.pathname.startsWith(`${ADMIN_API}/`)) {
      return adminApi(request, url);
    }
    if (url.pathname.startsWith(`${PUBLIC_API}/`)) return publicApi(request, url);
    if (!['GET', 'HEAD'].includes(method)) return J({ error: '허용되지 않은 요청입니다.' }, 405, method);
    if (same(url.pathname, ADMIN_PATH)) return H(renderAdmin(), 200, method);
    if (same(url.pathname, SUBSCRIBE_PATH)) return H(renderSubscribe(await store.listGroups(), clean(url.searchParams.get('site'), 20)), 200, method);
    if (same(url.pathname, UNSUBSCRIBE_PATH)) {
      const token = clean(url.searchParams.get('t'), 200);
      const recipient = token ? await store.getRecipientByToken(token) : null;
      const group = recipient ? await store.getGroup(recipient.groupId) : null;
      return H(renderUnsubscribe(token, recipient && !recipient.unsubscribedAt ? { ...recipient, groupName: group?.name } : null), 200, method);
    }
    if (url.pathname.startsWith(`${PHOTO_PATH}/`) && (method === 'GET' || method === 'HEAD')) {
      const name = url.pathname.slice(PHOTO_PATH.length + 1);
      if (!files || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) return J({ error: 'not_found' }, 404, method);
      const object = await files.get(`${PHOTO_PREFIX}${name}`);
      if (!object) return J({ error: 'not_found' }, 404, method);
      const type = object.httpMetadata?.contentType || 'image/jpeg';
      return new Response(method === 'HEAD' ? null : object.body, { status: 200, headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'", ...extraHeaders } });
    }
    if (url.pathname.startsWith(`${LETTER_PATH}/`)) {
      const id = decodeURIComponent(url.pathname.slice(LETTER_PATH.length + 1).replace(/\/+$/, ''));
      const dispatch = /^send-[0-9a-f-]{36}$/.test(id) ? await store.getDispatch(id) : null;
      if (!dispatch || dispatch.status === 'DRAFT') return J({ error: 'not_found' }, 404, method);
      return H(renderLetter(dispatch), 200, method);
    }
    if (same(url.pathname, `${PUBLIC_PATH}/embed.css`)) return new Response(method === 'HEAD' ? null : NEWSLETTER_PANEL_CSS, { status: 200, headers: { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
    if (same(url.pathname, `${PUBLIC_PATH}/embed.js`)) return new Response(method === 'HEAD' ? null : embedScript(), { status: 200, headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
    const go = to => new Response(null, { status: 301, headers: { location: to, 'cache-control': 'public, max-age=300' } });
    // 예전 개별 주소 /sosik/n/<id> → 그 사이트 소식지 주소
    if (url.pathname.startsWith(`${NEWSLETTER_PATH}/`)) {
      const id = decodeURIComponent(url.pathname.slice(NEWSLETTER_PATH.length + 1).replace(/\/+$/, ''));
      const n = /^nl-[0-9a-f-]{36}$/.test(id) ? await store.getNewsletter(id) : null;
      if (!n || n.status !== 'PUBLISHED' || !SITES[n.site]) return J({ error: 'not_found' }, 404, method);
      return go(issuePath(n));
    }
    // 사이트별 소식지 모듈 화면: /sosik/<slug>[/my|/admin|/n/<id>]
    const parts = url.pathname.slice(PUBLIC_PATH.length + 1).replace(/\/+$/, '').split('/');
    const scoped = url.pathname.startsWith(`${PUBLIC_PATH}/`) ? siteBySlug(parts[0]) : null;
    if (scoped) {
      const tail = parts.slice(1);
      if (!tail.length) return H(renderSiteNewsletters(scoped, await store.listNewsletters()), 200, method);
      if (tail.length === 1 && tail[0] === 'my') return H(renderSiteMy(scoped), 200, method);
      // 2026-12-19: 사이트 관리자 「소식지 관리」 — 모든 사이트 같은 화면(주간 초안 목록 → 검토 → 공개·발송).
      if (tail.length === 1 && tail[0] === 'admin') return H(renderSiteNewsletterAdmin(scoped), 200, method);
      if (tail.length === 2 && tail[0] === 'n') {
        const n = /^nl-[0-9a-f-]{36}$/.test(tail[1]) ? await store.getNewsletter(tail[1]) : null;
        if (!n || n.status !== 'PUBLISHED' || n.site !== scoped.key) return J({ error: 'not_found' }, 404, method);
        return H(renderSiteIssue(scoped, n), 200, method);
      }
      return J({ error: 'not_found' }, 404, method);
    }
    if (same(url.pathname, PUBLIC_PATH)) {
      // 사용자는 사이트를 고르지 않는다: 예전 ?site= / ?org= 주소는 그 사이트 소식지로 보내고,
      // /sosik 자체는 EKODI 플랫폼 사이트의 소식지 메뉴다.
      const legacy = siteKey(url.searchParams.get('site')) || siteKey(url.searchParams.get('org'));
      if (legacy) return go(sitePath(legacy));
      return H(renderSiteNewsletters(SITES.platform, await store.listNewsletters()), 200, method);
    }
    return J({ error: 'not_found' }, 404, method);
  };
}
