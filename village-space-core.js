// EKODI-VILLAGE-SPACE-001 — 마을공동체 공통모듈의 순수 규칙(입출력 없음). 모든 마을이 같은 규칙을 쓴다.
export const VILLAGE_MODULE_ID = 'EKODI-VILLAGE-SPACE-001';
export const VILLAGE_MENUS = Object.freeze({ overview: '마을소개', news: '마을소식', schedule: '마을일정', people: '마을조직', stats: '마을통계', finance: '마을회계', proposals: '주민제안', care: '돌봄·나눔', dialogue: '소통광장', support: '지원사업', records: '회의록·기록', living: '생활안내' });
export const VILLAGE_THEMES = Object.freeze(['green', 'blue', 'amber', 'plum']);
export const PROPOSAL_AREAS = Object.freeze(['생활환경', '안전', '복지·돌봄', '문화·교육', '공동체 활동', '기타']);
export const PROPOSAL_STATES = Object.freeze({ received: '접수', reviewing: '검토 중', answered: '답변', done: '처리 완료', declined: '추진 어려움', withdrawn: '철회' });
export const RETENTION_DAYS = Object.freeze([180, 365, 1095]);
// 출처가 있어야 공개할 수 있는 메뉴(사실·수치·공공정보).
export const SOURCE_REQUIRED = Object.freeze(['overview', 'stats', 'support', 'records', 'living']);
// 마을의 적법한 운영 승인 전에는 공개하지 않는 메뉴.
export const OFFICIAL_ONLY = Object.freeze(['finance']);
const SLUG_RE = /^[a-z][a-z0-9-]{1,38}[a-z0-9]$/;
const RESERVED = new Set(['admin', 'my', 'api', 'public', 'new', 'space', 'app', 'media', 'operation-status']);
export const villageSlug = (value = '') => { const v = String(value ?? '').trim().toLowerCase(); return SLUG_RE.test(v) && !RESERVED.has(v) ? v : ''; };
export const villageTenant = (slug) => `village-${slug}`;

export class VillageInputError extends Error { constructor(message, code = 'INVALID_INPUT') { super(message); this.code = code; } }
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
export const validDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
function day(v, label) { const d = line(v, 10); if (d && !validDay(d)) throw new VillageInputError(`${label}을(를) 확인해 주세요.`); return d; }
export function safeHttps(v) {
  const raw = line(v, 800); if (!raw) return '';
  let u; try { u = new URL(raw); } catch { throw new VillageInputError('링크 주소를 확인해 주세요.'); }
  if (u.protocol !== 'https:' || u.username || u.password) throw new VillageInputError('https로 시작하는 공개 주소만 쓸 수 있습니다.');
  return u.href;
}
export function youtubeId(v) {
  const href = safeHttps(v); if (!href) return '';
  const u = new URL(href), host = u.hostname.replace(/^(www|m)\./, '');
  const id = host === 'youtu.be' ? u.pathname.slice(1) : host === 'youtube.com' ? (u.searchParams.get('v') || /^\/(?:shorts|live|embed)\/([^/]+)/.exec(u.pathname)?.[1] || '') : '';
  if (!/^[\w-]{11}$/.test(id)) throw new VillageInputError('유튜브 영상 주소만 연결할 수 있습니다.');
  return id;
}
export const MEDIA_RE = /^vm-[0-9a-f-]{36}$/;

export function cleanContent(input) {
  const s = input && typeof input === 'object' ? input : {};
  if (!Object.hasOwn(VILLAGE_MENUS, s.category)) throw new VillageInputError('마을 메뉴를 선택해 주세요.');
  const doc = {
    title: line(s.title, 120), body: text(s.body, 10000), asOf: day(s.asOf, '기준일'), eventOn: day(s.eventOn, '행사일'),
    time: line(s.time, 40), place: line(s.place, 80), source: line(s.source, 120), sourceUrl: safeHttps(s.sourceUrl),
    mediaId: line(s.mediaId, 40), mediaAlt: line(s.mediaAlt, 160), youtube: s.youtube ? (/^[\w-]{11}$/.test(s.youtube) ? s.youtube : youtubeId(s.youtube)) : '',
  };
  if (!doc.title || !doc.body) throw new VillageInputError('제목과 내용을 적어 주세요.');
  if (doc.mediaId && !MEDIA_RE.test(doc.mediaId)) throw new VillageInputError('사진을 다시 골라 주세요.');
  if (doc.mediaId && !doc.mediaAlt) throw new VillageInputError('사진 설명을 적어 주세요.');
  return { category: s.category, doc };
}
// 공개 전 확인: 승인 전 잠금, 기준일, 출처, 사실·동의 확인. 빠진 것이 없으면 빈 문자열.
export function publishBlock(category, doc, { official = false, confirmed = false } = {}) {
  if (OFFICIAL_ONLY.includes(category) && !official) return ['OFFICIAL_APPROVAL_REQUIRED', '마을회계는 마을의 공개 결정이 확인된 뒤 공개할 수 있습니다.'];
  if (!doc.asOf) return ['AS_OF_REQUIRED', '기준일을 적어야 공개할 수 있습니다.'];
  if (category === 'schedule' && !doc.eventOn) return ['EVENT_DATE_REQUIRED', '행사일을 적어야 공개할 수 있습니다.'];
  if (SOURCE_REQUIRED.includes(category) && !doc.source && !doc.sourceUrl) return ['SOURCE_REQUIRED', '출처를 적어야 공개할 수 있습니다.'];
  if (!confirmed) return ['CONFIRM_REQUIRED', '사실관계와 공개 동의를 확인해 주세요.'];
  return null;
}
export function cleanProposal(input) {
  const s = input && typeof input === 'object' ? input : {};
  const out = { area: PROPOSAL_AREAS.includes(s.area) ? s.area : '기타', title: line(s.title, 100), body: text(s.body, 3000), publicOk: s.publicOk === true ? 1 : 0 };
  if (out.title.length < 2 || out.body.length < 10) throw new VillageInputError('제목과 내용(10자 이상)을 적어 주세요.');
  if (s.agreed !== true) throw new VillageInputError('접수 안내에 동의해 주세요.', 'CONSENT_REQUIRED');
  return out;
}
export function cleanFinance(input, year) {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 1980 || y > 2100) throw new VillageInputError('연도를 확인해 주세요.');
  const rows = Array.isArray(input?.items) ? input.items : [];
  if (!rows.length || rows.length > 100) throw new VillageInputError('항목을 1개 이상 100개 이하로 적어 주세요.');
  const items = rows.map((r) => {
    const side = r?.side === 'income' || r?.side === 'expense' ? r.side : '', item = line(r?.item, 60), amount = Number(r?.amount);
    if (!side || !item || !Number.isSafeInteger(amount) || amount < 0 || amount > 1e12) throw new VillageInputError('항목 이름과 금액(0 이상의 정수)을 확인해 주세요.');
    return { side, item, amount };
  });
  const asOf = day(input?.asOf, '기준일');
  if (!asOf) throw new VillageInputError('기준일을 적어 주세요.');
  const sum = (side) => items.filter((i) => i.side === side).reduce((n, i) => n + i.amount, 0), income = sum('income'), expense = sum('expense');
  return { year: y, asOf, note: line(input?.note, 500), items, income, expense, balance: income - expense };
}
export function cleanSpace(input) {
  const slug = villageSlug(input?.slug), out = { slug, name: line(input?.name, 40), province: line(input?.province, 30), county: line(input?.county, 30), town: line(input?.town, 30), ri: line(input?.ri, 30) };
  if (!slug) throw new VillageInputError('주소는 영문 소문자로 시작하는 3~40자(영문·숫자·-)로 적어 주세요.');
  if (!out.name || !out.province || !out.county || !out.town) throw new VillageInputError('마을 이름과 시도·시군구·읍면동을 적어 주세요.');
  return out;
}
export function cleanSettings(input) {
  const days = Number(input?.retentionDays);
  if (!VILLAGE_THEMES.includes(input?.theme) || !RETENTION_DAYS.includes(days) || typeof input?.proposalsEnabled !== 'boolean') throw new VillageInputError('설정 값을 확인해 주세요.');
  return { tagline: line(input.tagline, 80), theme: input.theme, retentionDays: days, proposalsEnabled: input.proposalsEnabled };
}
// 역할: 플랫폼 최고관리자는 사이트를 관리할 수 있지만 마을대표로 표시하지 않는다.
export function villageRole({ scope = '', grantRole = '' } = {}) {
  if (scope === 'platform' || scope === 'tenant' || scope === 'tenant-delegated') return 'site_admin';
  if (grantRole === 'staff') return 'committee';
  if (grantRole === 'member') return 'resident';
  return 'visitor';
}
export const isOfficial = (space) => Number(space?.official_approval) === 1 && Boolean(String(space?.approval_ref || '').trim());
export const isRepresentative = (space, email) => isOfficial(space) && Boolean(email) && String(space.representative_email || '').toLowerCase() === String(email).toLowerCase();
