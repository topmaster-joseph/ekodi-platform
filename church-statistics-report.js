// 에코디교회 교세통계(CHURCH-STATISTICS-001, 2026-12-25 소유자 지시)
// 예장통합 총회 교세통계 입력 순서(기본정보 → 교역자·제직 → 교인수·신급 → 교회학교 → 결산 → 부동산·선교비)로
// 교인명부에서 셀 수 있는 값은 자동으로 세고, 명부에 없는 값만 사람이 입력한다. 직접 입력값의 원본은 원장 문서의 「교세통계」 탭(연도별 한 줄).
// 칸 이름·순서는 총회 홈페이지 출력물(2025년 12월 말 기준 집계표)과 대조했다(church-statistics-form.js).
import { CHURCH_OFFICES, FAITH_LEVELS, ageBand, churchStatistics, officeOf } from './church-roster-care.js';

export const VERIFIED_FORM = true;
// 연도별 총회 공문 안내(공개 문서: 통계위원회 「교회 교세 통계 인터넷 입력 요청」, 행정·재무처-15490, 2026.12.08).
// 공문 별지의 교회 접속코드는 로그인 수단이므로 코드·화면·원장 어디에도 기록하지 않는다.
export const REPORT_GUIDES = Object.freeze({ 2026: Object.freeze({
  source: '총회 통계위원회 공문(행정·재무처-15490, 2026.12.08)', opens: '2027-01-01', closes: '2027-03-31', presbytery: '목포노회', contact: '총회 행정·재무처 02-741-4350 (내선 9111~2)',
}) });
export const REPORT_FIELDS = Object.freeze({
  basic: Object.freeze(['교회명', '노회·시찰', '담임목사', '교회주소', '교회전화']),
  // 총회는 해마다 한 해의 수입·지출 결산액을 받고, 세부 결산은 노회 안내에 따른다(2026.12.08 공문).
  totals: Object.freeze(['수입 결산액', '지출 결산액']),
  settlement: Object.freeze(['경상수입', '경상지출', '선교비', '교육비', '인건비', '운영관리비']),
  mission: Object.freeze(['국내선교비', '세계선교비']),
  notes: Object.freeze(['부목사 현황', '교회학교 현황', '개척교회·부동산', '국내선교비 내역', '세계선교비 내역', '메모']),
});
export const REPORT_INPUTS = Object.freeze(Object.values(REPORT_FIELDS).flat());
export const REPORT_MONEY = Object.freeze([...REPORT_FIELDS.totals, ...REPORT_FIELDS.settlement, ...REPORT_FIELDS.mission]);
// 총회 서식의 세부 칸과 총회 제출본은 칸 수가 많아 JSON 한 칸에 담는다. 앞쪽 열(합계 등)은 사람이 읽는 요약이다.
export const REPORT_JSON_COLUMNS = Object.freeze(['세부입력', '총회제출본']);
export const REPORT_COLUMNS = Object.freeze(['연도', ...REPORT_INPUTS, '수정자', '최종수정', ...REPORT_JSON_COLUMNS]);

// 나이별 행: 0~18세는 한 살 단위, 그 뒤는 10년 단위. 출생연도를 함께 보여 총회 입력칸과 바로 맞춰 볼 수 있게 한다.
export function ageRows(year) {
  const single = Array.from({ length: 19 }, (_, age) => ({ key: `${age}세`, born: `${year - age}` }));
  const decades = [20, 30, 40, 50, 60, 70, 80].map(d => ({ key: `${d}대`, born: `${year - d + 1}~${year - d - 8}` }));
  return [...single, ...decades, { key: '90대 이상', born: `${year - 89} 이전` }];
}
const ageKey = (birth, year) => {
  const band = ageBand(birth, year);
  if (!band) return '';
  const age = year - Number(String(birth).slice(0, 4));
  return age <= 18 ? `${age}세` : band;
};
const pair = () => ({ 남: 0, 여: 0 });

export function churchReport(rows, year) {
  const asOf = `${year}-12-31`;
  const members = rows.filter(v => (!v.등록일 || v.등록일 <= asOf) && (!v.상태 || v.상태 === '재적'));
  const base = churchStatistics(rows, year);
  const ages = ageRows(year).map(r => ({ ...r, 원입: pair(), 세례: pair(), 전체: pair() }));
  const byAge = new Map(ages.map(r => [r.key, r]));
  const offices = Object.fromEntries(CHURCH_OFFICES.filter(o => o !== '성도').map(o => [o, { 시무: pair(), '은퇴·기타': pair() }]));
  const school = {}, incomplete = [];
  const newly = { 등록: pair(), ...Object.fromEntries(FAITH_LEVELS.slice(1).map(k => [k, pair()])) };
  const within = d => Boolean(d) && d.slice(0, 4) === String(year);
  for (const v of members) {
    const sex = v.성별 === '남' || v.성별 === '여' ? v.성별 : '';
    const level = FAITH_LEVELS.includes(v.신급) ? v.신급 : '';
    const row = byAge.get(ageKey(v.생년월일, year));
    const office = officeOf(v['직분·역할']);
    const need = [!sex && '성별', !row && '생년월일', !level && '신급', office && !v.시무구분 && '시무구분'].filter(Boolean);
    if (need.length) incomplete.push({ 이름: v.이름, 항목: need });
    if (v.교회학교) school[v.교회학교] = (school[v.교회학교] || 0) + 1;
    if (!sex) continue;
    if (row) {
      row.전체[sex] += 1;
      if (level) row[level === '원입교인' ? '원입' : '세례'][sex] += 1;
    }
    if (office && v.시무구분) offices[office][v.시무구분 === '시무' ? '시무' : '은퇴·기타'][sex] += 1;
    if (within(v.등록일)) newly.등록[sex] += 1;
    if (within(v.신급일) && newly[level]) newly[level][sex] += 1;
  }
  return { year, asOf, total: base.total, baptized: base.baptized, households: base.households, noHousehold: base.missing.세대주, dormant: base.dormant, faith: base.faith, ages, offices, school, newly, incomplete };
}

// 결산 참고: 수입지출 원장의 그해 「거래」 합계. 경상·특별 구분은 원장에 없으므로 자동으로 확정하지 않는다.
export function ledgerTotals(rows, year) {
  const out = { 수입: 0, 지출: 0, 건수: 0 };
  for (const v of rows) {
    if (String(v.일자 || '').slice(0, 4) !== String(year) || (v.유형 && v.유형 !== '거래') || !(v.구분 in { 수입: 1, 지출: 1 })) continue;
    const amount = Number(String(v.금액 || '').replace(/[^\d-]/g, ''));
    if (!Number.isFinite(amount)) continue;
    out[v.구분] += amount; out.건수 += 1;
  }
  return out;
}
