// EKODI-MINUTES-MODULE-001 — 에코디 회의록 공통모듈의 순수 규칙(입출력 없음).
// 서버 API(workspace-minutes-api.js)·관리 화면(workspace-minutes-page.js)·사이트관리 메뉴(site-chrome-runtime.js)가 함께 쓴다.
export const MINUTES_MODULE_ID = 'EKODI-MINUTES-MODULE-001';
export const MINUTES_MENU_KEY = 'minutes';
export const MINUTES_STATES = Object.freeze({ draft: '작성 중', review: '검수 중', changes_requested: '수정 요청', approved: '확정' });
export const MINUTES_DECISION_STATES = Object.freeze({ agreed: '결정', deferred: '보류', check: '확인필요' });

// 사이트 경로·별칭 → 사이트 구분값(정본 slug).
const ALIASES = Object.freeze({ church: 'ekodi-church', ekodichurch: 'ekodi-church', mission: 'ekodimission', biz: 'ekodi-biz', ekodibiz: 'ekodi-biz', lab: 'ekodi-lab', ekodilab: 'ekodi-lab', jubilee: 'jubilee-distribution', open: 'open-distribution', cheonggye: 'cheonggye-local', cgconnect: 'cheonggye-local' });
const SITE_PATHS = Object.freeze({ 'ekodi-church': 'ekodichurch', 'ekodi-biz': 'ekodibiz', 'ekodi-lab': 'ekodilab', 'jubilee-distribution': 'jubilee', 'open-distribution': 'open', 'cheonggye-local': 'cgconnect' });
const SITE_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;
// 자체 회의록 화면이 따로 있는 사이트(내부 회의록을 공통모듈로 옮기지 않는다).
export const MINUTES_EXCLUDED_SITES = Object.freeze(['seonammedi']);
// 상인회는 전용 회의록(임원 작성 → 회장 승인 → 정회원 공개, cgma-minutes-api.js)을 쓴다. 회의록이 둘이 되지 않게 공통모듈은 연결만 한다.
export const MINUTES_OWN_SITES = Object.freeze({ cgma: Object.freeze({ name: '청계면상인회', path: '/cgma/my/?tab=minutes-admin' }) });
const NOT_SITES = new Set(['admin', 'api', 'auth', 'my', 'shell', 'minutes', 'meet', 'live', 'checkin', 'overview', 'sites', 'workspace-api', ...MINUTES_EXCLUDED_SITES, ...Object.keys(MINUTES_OWN_SITES)]);
export function minutesSite(value = '') {
  const raw = String(value || '').trim().toLowerCase();
  const slug = ALIASES[raw] || raw;
  return SITE_RE.test(slug) && !NOT_SITES.has(slug) ? slug : '';
}
export function minutesAdminPath(slug = '') { const site = minutesSite(slug); return site ? `/${SITE_PATHS[site] || site}/admin/minutes` : ''; }
export function minutesSiteFromPath(pathname = '') {
  const match = /^\/([a-z0-9][a-z0-9-]{0,62})\/admin\/minutes\/?$/i.exec(String(pathname || ''));
  return match ? minutesSite(match[1]) : '';
}

// 사이트별 기본 회의 종류. 사이트에서 바꾸면 그 사이트에만 저장된다.
const TYPES = Object.freeze({
  'ekodi-church': ['당회', '제직회', '공동의회', '사역회의', '기타'],
  ekodimission: ['임원회의', '정기총회', '사역회의', '행사 준비회의', '기타'],
  cgmurrc: ['주민협의체 회의', '운영위원회', '총회', '기타'],
  mnubiz: ['임원회의', '정기총회', '행사 준비회의', '기타'],
  'jubilee-distribution': ['발기인 회의', '이사회', '총회', '기타'],
  'open-distribution': ['발기인 회의', '이사회', '총회', '기타'],
  'ekodi-biz': ['업무회의', '거래처 회의', '프로젝트 회의', '기타'],
  'ekodi-lab': ['연구회의', '세미나', '기타'],
  bbqcg: ['매장회의', '본사·거래처 회의', '기타'],
  pizzamaru: ['매장회의', '본사·거래처 회의', '기타'],
  yogurt: ['매장회의', '본사·거래처 회의', '기타'],
});
const DEFAULT_TYPES = Object.freeze(['정기회의', '임시회의', '총회', '기타']);
export function defaultMeetingTypes(slug = '') { return [...(TYPES[minutesSite(slug)] || DEFAULT_TYPES)]; }

const line = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
const day = (value) => { const v = line(value, 10); return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v ? v : ''; };
const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);

export function cleanMeetingTypes(value) {
  const rows = [...new Set(list(value, 12).map((v) => line(v, 30)).filter(Boolean))];
  return rows.length ? rows : null;
}
// 저장 형식은 하나로 고정한다. 모르는 항목은 버리고, 정하지 않은 결정은 '확인필요'로 남긴다(AI가 결정으로 바꾸지 못한다).
export function cleanMinutes(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    title: line(source.title, 200), meetingType: line(source.meetingType, 30), meetingOn: day(source.meetingOn),
    body: {
      time: line(source.time, 60), place: line(source.place, 120), attendees: text(source.attendees, 3000),
      agenda: text(source.agenda, 5000), discussion: text(source.discussion, 30000),
      decisions: list(source.decisions, 60).map((d) => ({ text: line(d?.text, 1000), status: Object.hasOwn(MINUTES_DECISION_STATES, d?.status) ? d.status : 'check' })).filter((d) => d.text),
      tasks: list(source.tasks, 60).map((t) => ({ text: line(t?.text, 1000), owner: line(t?.owner, 60), due: day(t?.due) })).filter((t) => t.text),
    },
  };
}

// 확정된 회의록은 고치지 않는다. 고칠 일이 있으면 정정본을 새로 만든다.
export function canEdit(row) { return Boolean(row) && row.status === 'active' && row.state !== 'approved'; }
export function transition(row, action, { actor = '', independentApproval = false } = {}) {
  if (!row || row.status !== 'active') return { ok: false, code: 'NOT_FOUND', error: '회의록을 찾을 수 없습니다.' };
  if (action === 'submit') return ['draft', 'changes_requested'].includes(row.state) ? { ok: true, state: 'review' } : { ok: false, code: 'STATE_CONFLICT', error: '작성 중이거나 수정 요청된 회의록만 검수를 요청할 수 있습니다.' };
  if (action === 'changes') return row.state === 'review' ? { ok: true, state: 'changes_requested' } : { ok: false, code: 'STATE_CONFLICT', error: '검수 중인 회의록에만 수정을 요청할 수 있습니다.' };
  if (action === 'approve') {
    if (row.state !== 'review') return { ok: false, code: 'STATE_CONFLICT', error: '검수 중인 회의록만 확정할 수 있습니다.' };
    if (independentApproval && [row.created_by, row.updated_by].includes(actor)) return { ok: false, code: 'INDEPENDENT_APPROVAL_REQUIRED', error: '이 사이트는 작성자가 아닌 다른 관리자가 확정하도록 설정돼 있습니다.' };
    return { ok: true, state: 'approved' };
  }
  return { ok: false, code: 'UNKNOWN_ACTION', error: '요청한 기능이 없습니다.' };
}

// 사이트관리 메뉴에 「회의록」을 붙인다. 최고관리자가 켠 사이트이고 '사용자·권한' 권한이 있을 때만 호출한다.
export function withMinutesMenu(adminHub, slug) {
  const href = minutesAdminPath(slug);
  if (!adminHub || !href || !Array.isArray(adminHub.groups) || adminHub.groups.some((g) => (g.items || []).some((i) => i.key === MINUTES_MENU_KEY))) return adminHub;
  return Object.freeze({ ...adminHub, groups: [...adminHub.groups, { id: 'common-modules', label: '회의', items: [{ key: MINUTES_MENU_KEY, label: '회의록', href: `${href}?embed=my`, top: false }] }] });
}
export async function minutesEnabledSites(env) {
  try { return new Set(((await env.DB.prepare('SELECT tenant_slug FROM workspace_minutes_sites WHERE enabled=1').all())?.results || []).map((r) => r.tenant_slug)); } catch { return new Set(); }
}
