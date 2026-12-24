// 에코디교회 교인명부 확장(CHURCH-ROSTER-CARE-001, 2026-12-25 소유자 지시)
// - 예장통합 총회 교세통계에 필요한 교인별 항목(성별·출생연도·신급·직분·시무 여부·세대·교회학교)을 명부에서 선택 입력한다.
// - 돌봄·후속은 별도 화면이 아니라 교인명부의 각 교인 아래 이력으로 관리한다(원본: 같은 원장 문서의 「돌봄이력」 탭).
// - 돌봄 이력은 돌봄 권한(tenant.care.manage)이 있는 역할만 읽고 쓴다. 상담 전문은 기록하지 않는다.
import { TENANT_ADMIN_CAPABILITIES, tenantAdminCan } from './tenant-admin-policy.js';

export const FAITH_LEVELS = Object.freeze(['원입교인', '유아세례교인', '아동세례교인', '세례교인(입교인)']);
export const CHURCH_OFFICES = Object.freeze(['목사', '전도사', '교육전도사', '장로', '안수집사', '권사', '집사', '성도']);
export const ROSTER_BASE_COLUMNS = Object.freeze(['이름', '구분', '상태', '등록일', '연락처', '생년월일', '주소', '직분·역할', '비고']);
// 원장 문서 머리줄에 아직 없으면 첫 저장 때 오른쪽 끝에 자동으로 더한다(기존 열·값은 그대로).
export const ROSTER_STAT_COLUMNS = Object.freeze(['성별', '신급', '신급일', '시무구분', '세대주', '교회학교']);
export const ROSTER_ID_COLUMN = '교인번호';

export const CARE_TYPES = Object.freeze(['심방', '연락', '기도', '상담', '새가족 후속', '경조사', '기타']);
export const CARE_STATUSES = Object.freeze(['대기', '진행', '완료', '취소']);
export const CARE_OPEN = Object.freeze(['대기', '진행']);
export const CARE_COLUMNS = Object.freeze(['기록번호', '교인번호', '이름', '일자', '유형', '내용', '다음 행동', '예정일', '상태', '완료일', '기록자', '최종수정', '변경이력']);
export const CARE_INPUT_COLUMNS = Object.freeze(['일자', '유형', '내용', '다음 행동', '예정일', '상태']);
const CARE_ROLES_DENIED = new Set(['site_ai_auditor']);
export const canManageCare = role => !CARE_ROLES_DENIED.has(String(role || '').toLowerCase()) && tenantAdminCan(role, TENANT_ADMIN_CAPABILITIES.care);

const kst = now => new Date(now.getTime() + 9 * 3600e3).toISOString();
export const kstToday = (now = new Date()) => kst(now).slice(0, 10);
export const kstStamp = (now = new Date()) => kst(now).slice(0, 16).replace('T', ' ');
const randomTail = () => crypto.randomUUID().replaceAll('-', '').slice(0, 6);
export const newMemberId = (now = new Date()) => `M${kstToday(now).slice(2).replaceAll('-', '')}-${randomTail()}`;
export const newCareId = (now = new Date()) => `C${kstToday(now).slice(2).replaceAll('-', '')}-${randomTail()}`;

// 연락처: 숫자만 저장한다(하이픈·공백 허용 입력). 해외 번호는 + 로 시작. 실패 시 null.
export function normalizePhone(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (!/^\+?[\d\s().-]+$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  return /^0\d{8,11}$/.test(digits) ? digits : null;
}

// 돌봄 기록 입력 검사 뒤의 상태·완료일·변경 이력 정리
export function composeCareRecord(input, { current = null, member, actor, now = new Date() }) {
  const today = kstToday(now), stamp = kstStamp(now);
  const row = { ...(current || {}), ...input };
  row.일자 ||= today;
  row.상태 ||= row['다음 행동'] || row.예정일 ? '대기' : '완료';
  row.완료일 = row.상태 === '완료' ? (current?.상태 === '완료' && current.완료일) || today : '';
  row.최종수정 = stamp;
  if (!current) {
    return { ...row, 기록번호: newCareId(now), 교인번호: member.id, 이름: member.name, 기록자: actor, 변경이력: `${stamp} ${actor} 등록(${row.상태})` };
  }
  const cut = v => { const s = String(v || '없음').replace(/\s+/g, ' '); return s.length > 40 ? `${s.slice(0, 40)}…` : s; };
  const changes = CARE_INPUT_COLUMNS.filter(c => String(current[c] || '') !== String(row[c] || '')).map(c => `${c}: ${cut(current[c])} → ${cut(row[c])}`);
  const lines = String(current.변경이력 || '').split('\n').filter(Boolean);
  if (changes.length) lines.push(`${stamp} ${actor} ${changes.join(' / ')}`);
  row.변경이력 = lines.slice(-30).join('\n');
  return row;
}

// ---------- 교세통계 집계 ----------
// 총회 공표표의 출생연도 구간과 같게 센다: 0~18세는 기준연도-출생연도, 그 뒤는 20대(기준연도-19 ~ -28년생) … 90대 이상.
// 출처: 대한예수교장로회총회 교세통계(2025.12.31 기준) 연령대별 교인 분포표.
export function ageBand(birth, year) {
  const born = Number(String(birth || '').slice(0, 4));
  const age = year - born;
  if (!born || age < 0 || age > 130) return '';
  if (age <= 6) return '영아·유아·유치(0~6)';
  if (age <= 12) return '아동(7~12)';
  if (age <= 15) return '중등(13~15)';
  if (age <= 18) return '고등(16~18)';
  const decade = Math.min(90, Math.floor((age + 1) / 10) * 10);
  return decade === 90 ? '90대 이상' : `${decade}대`;
}
export const AGE_BANDS = Object.freeze(['영아·유아·유치(0~6)', '아동(7~12)', '중등(13~15)', '고등(16~18)', '20대', '30대', '40대', '50대', '60대', '70대', '80대', '90대 이상']);
export function officeOf(text) {
  const v = String(text || '').replace(/\s+/g, '');
  if (!v || v.includes('사모')) return '';
  return ['교육전도사', '전도사', '목사', '장로', '안수집사', '권사', '집사'].find(o => v.includes(o)) || '';
}
// 교회 입력 기간(1~3월)에는 지난해 말, 그 밖에는 올해 말 기준
export function defaultStatYear(now = new Date()) {
  const today = kstToday(now), y = Number(today.slice(0, 4));
  return Number(today.slice(5, 7)) <= 3 ? y - 1 : y;
}
export function churchStatistics(rows, year = defaultStatYear()) {
  const asOf = `${year}-12-31`;
  const table = keys => Object.fromEntries(keys.map(k => [k, { 남: 0, 여: 0, 미입력: 0, 계: 0 }]));
  const NONE = '미입력';
  const faith = table([...FAITH_LEVELS, NONE]), ages = table([...AGE_BANDS, NONE]);
  const officeKeys = CHURCH_OFFICES.filter(o => o !== '성도');
  const offices = Object.fromEntries(officeKeys.map(o => [o, { 시무: 0, '은퇴·기타': 0, 미입력: 0, 계: 0 }]));
  const missing = { 성별: 0, 생년월일: 0, 신급: 0, 세대주: 0, 시무구분: 0 };
  const households = new Set();
  let total = 0, dormant = 0;
  for (const v of rows) {
    if (v.등록일 && v.등록일 > asOf) continue;
    if (v.상태 === '휴면') { dormant += 1; continue; }
    if (v.상태 && v.상태 !== '재적') continue;
    total += 1;
    const sex = v.성별 === '남' || v.성별 === '여' ? v.성별 : NONE;
    const level = FAITH_LEVELS.includes(v.신급) ? v.신급 : NONE;
    const band = ageBand(v.생년월일, year) || NONE;
    for (const cell of [faith[level], ages[band]]) { cell[sex] += 1; cell.계 += 1; }
    if (sex === NONE) missing.성별 += 1;
    if (level === NONE) missing.신급 += 1;
    if (band === NONE) missing.생년월일 += 1;
    if (v.세대주) households.add(v.세대주); else missing.세대주 += 1;
    const office = officeOf(v['직분·역할']);
    if (office) {
      const duty = v.시무구분 === '시무' ? '시무' : v.시무구분 ? '은퇴·기타' : NONE;
      offices[office][duty] += 1; offices[office].계 += 1;
      if (duty === NONE) missing.시무구분 += 1;
    }
  }
  const baptized = FAITH_LEVELS.slice(1).reduce((sum, k) => sum + faith[k].계, 0);
  return { year, asOf, total, dormant, baptized, faith, ages, offices, households: households.size, missing };
}
