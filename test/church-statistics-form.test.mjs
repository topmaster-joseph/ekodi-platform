import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AGE_KEYS, COUNT_KEYS, DETAIL_KEYS, FINANCE, SCHOOLS, cleanFormValues, financeSum, parseAssemblyReport } from '../church-statistics-form.js';
import { REPORT_COLUMNS } from '../church-statistics-report.js';

// 총회 출력물과 같은 배치의 가상 집계표(실제 교회 자료 아님). 낱말마다 좌표가 있고 굵은 글씨는 두 번 겹친다.
const row = (y, ...cells) => cells.flatMap(([x, text, bold]) => {
  let at = x;
  return String(text).split(' ').flatMap(str => { const w = str.length * 5, i = { str, x: at, y, w }; at += w + 2; return bold ? [i, { ...i, x: i.x - 0.6 }] : [i]; });
});
function sheet({ incomeTotal = '3,000' } = {}) {
  const ages = AGE_KEYS.map((k, i) => row(700 - i * 11, [300, k === '7세' ? '7세/초1(2018년생)' : `${k}(출생)`], ...Array.from({ length: 9 }, (_, c) => [400 + c * 18, k === '40대' ? [2, 1, 3, 1, 1, 2, 1, 0, 1][c] : 0])));
  const page1 = [row(800, [212, '시험 교회 교세 통계 집계표', true]), row(779, [484, '주후 2025 년 12 월 말 기준']),
    row(745, [83, '노회', true], [215, '교회', true]), row(727, [78, '시험노회'], [207, '시험교회']),
    row(710, [32, '지역구분', true], [71, '대도시 □'], [204, '농어촌 ■']), row(692, [32, '당회조직', true], [119, '조직 □'], [230, '미조직 ■']), row(674, [32, '자립구분', true], [119, '자립 ■'], [227, '자립대상 □']),
    row(656, [32, '교회창립', true], [151, '2020 년 03 월 05 일']), row(639, [165, '(12345)']), row(634, [32, '교회주소', true]), row(629, [103, '시험도 시험군 시험길 1']),
    row(600, [32, '전화', true], [100, '교회'], [200, '061-000-0000']), row(560, [70, '성명'], [190, '홍길동']), row(520, [70, '구분'], [190, '위임목사(남)']),
    row(480, [32, '전도사 수'], [160, 1], [210, 2], [260, 3]), row(468, [32, '교육전도사 수'], [160, 0], [210, 1], [260, 1]),
    row(440, [32, '시무 장로'], [160, 2], [210, 1], [260, 3]), row(428, [32, '시무 권사'], [210, 4], [260, 4]), row(416, [32, '시무 안수집사'], [160, 5], [260, 5]), row(404, [32, '집사'], [160, 6], [210, 7], [260, 13]),
    ...ages, row(400, [300, '전체 교인수 총계', true], ...[2, 1, 3, 1, 1, 2, 1, 0, 1].map((n, c) => [400 + c * 18, n])), row(388, [300, '교인 세대 수', true], [380, '2 세대']),
    row(350, [300, '세례(입교)'], [420, 1], [460, 0], [510, 1]), row(300, [300, '초신자(새신자) 등록 수'], [480, 1], [510, 2], [540, 3]), row(288, [300, '주일장년예배 평균 출석 인원'], [540, 12])].flat();
  const page2 = [row(700, [32, '중등부'], [152, '■'], [196, '□'], [230, 1], [250, 2], [270, 3]), row(680, [32, '중고등부(통합)'], [152, '□'], [196, '■'], [230, 0], [250, 0], [270, 0]),
    row(710, [302, '십일조 헌금'], [390, '2,000'], [432, '예배비'], [530, '500']), row(690, [302, '주일 헌금'], [390, '900'], [432, '국내선교비'], [530, '1,500']), row(670, [302, '건축헌금'], [390, '100'], [432, '차기이월금'], [530, '1,000']),
    row(650, [302, '수입총계', true], [390, incomeTotal, true], [432, '지출총계', true], [530, '3,000', true]), row(630, [302, '2026 년도 교회 예산(특별회계포함)'], [530, '4,000 원']),
    row(600, [302, '교회본당'], [440, '10 m²'], [530, '20.5 m²']), row(560, [450, '제출일 2026 년 01 월 02 일'])].flat();
  const page3 = [row(760, [32, '9. 국내선교비 지원현황', true]), row(740, [32, '번호', true], [80, '분류', true]), row(720, [38, 1], [80, '농어촌'], [150, '김아무'], [240, '시험군'], [410, '01000000000'], [520, '1500'])].flat();
  return [page1, page2, page3].map(items => ({ width: 595, items }));
}

test('총회 집계표의 칸을 읽고 인쇄된 총계와 맞춰 본다', () => {
  const r = parseAssemblyReport(sheet()), V = r.values;
  assert.deepEqual([r.year, r.submittedOn, r.warnings], [2025, '2026-01-02', []]);
  assert.deepEqual([r.columns.교회명, r.columns['노회·시찰'], r.columns.교회주소, r.columns.교회전화, r.columns.담임목사], ['시험교회', '시험노회', '시험도 시험군 시험길 1', '061-000-0000', '홍길동']);
  assert.deepEqual([V.지역구분, V.당회조직, V.자립구분, V.교회창립, V.담임구분], ['농어촌', '미조직', '자립', '2020-03-05', '위임목사(남)']);
  assert.deepEqual([V['교역자.전도사.여'], V['교역자.교육전도사.여'], V['교역자.교육전도사.남']], ['2', '1', undefined]);
  assert.deepEqual([V['제직.시무 장로.남'], V['제직.시무 권사.여'], V['제직.시무 안수집사.남'], V['제직.집사.여']], ['2', '4', '5', '7']);
  assert.deepEqual([V['연령.40대.전체.남'], V['연령.40대.세례.여'], V['연령.40대.원입.남'], V.세대수], ['2', '1', '1', '2']);
  assert.deepEqual([V['신급.세례(입교).남'], V['현황.초신자(새신자) 등록.여'], V['현황.평균출석']], ['1', '2', '12']);
  assert.deepEqual([V['학교.중등부.설치'], V['학교.중등부.여'], V['학교.중고등부(통합).설치']], ['있음', '2', undefined]);
  assert.deepEqual([financeSum(V, '경상수입'), V['재정.건축헌금'], V['재정.다음해 예산'], V['부동산.교회본당.연']], [2900, '100', '4000', '20.5']);
  assert.equal(r.columns['국내선교비 내역'], '농어촌 · 김아무 · 시험군 · 1,500원'); // 연락처는 옮기지 않는다
  assert.ok(Object.keys(V).every(k => DETAIL_KEYS.includes(k) || COUNT_KEYS.includes(k)));
});
test('총계가 다르거나 다른 문서면 알린다', () => {
  assert.match(parseAssemblyReport(sheet({ incomeTotal: '9,999' })).warnings[0], /수입/);
  assert.throws(() => parseAssemblyReport([{ width: 595, items: row(700, [30, '다른 문서']) }]), /집계표 PDF가 아닙니다/);
});
test('세부 칸은 정해진 이름과 형식만 받는다', () => {
  assert.deepEqual(cleanFormValues({ '재정.예배비': '1,200원', 모르는칸: 'x', '연령.40대.전체.남': '3' }).values, { '재정.예배비': '1200' });
  assert.match(cleanFormValues({ '현황.장애 교인.남': '많음' }).error, /숫자/);
  assert.match(cleanFormValues({ 지역구분: '섬' }).error, /대도시/);
  assert.equal(SCHOOLS.length, 24); assert.equal(Object.values(FINANCE).flat().length, 30);
  assert.equal(REPORT_COLUMNS.length, 26); // 원장은 A~Z 26열까지 읽는다
});
test('화면은 공용 서식 파일과 PDF 읽기 도구를 같은 사이트에서 불러온다', async () => {
  const [ui, site, build] = await Promise.all(['church-statistics-ui.js', 'site-worker.js', 'scripts/build.mjs'].map(f => readFile(new URL(`../${f}`, import.meta.url), 'utf8')));
  assert.ok(ui.includes("'/church-statistics-form.js?v=") && ui.includes("'/church-pdf.min.mjs'"));
  assert.ok(site.includes('church-statistics-form.js') && build.includes('church-statistics-form.js'));
});
