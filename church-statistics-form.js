// 예장통합 총회 「교회 교세 통계 집계표」 서식(CHURCH-STATISTICS-FORM-001, 2027-01-01).
// 총회 홈페이지 출력물(2025년 12월 말 기준 집계표)의 1~10번 칸 이름·순서를 그대로 옮긴 항목 정의와, 그 PDF를 읽는 함수.
// 서버(sheet-ledger-admin.js)와 화면(church-statistics-ui.js)이 함께 쓴다. 이 파일은 공개되므로 실제 교회 자료를 적지 않는다.
export const CHOICES = Object.freeze({ 지역구분: ['대도시', '중도시', '소도시', '농어촌', '도농복합'], 당회조직: ['조직', '미조직'], 자립구분: ['자립', '자립대상'] });
export const BASIC_TEXT = Object.freeze(['교회창립', '이메일', '홈페이지', '사택전화', 'FAX', '담임연락처', '담임구분']);
export const CLERGY = Object.freeze(['부목사', '교육목사', '전도사', '교육전도사', '타 교단 교역자']);
export const OFFICERS = Object.freeze({ '시무 장로': '남여', '기타 장로': '남여', '시무 권사': '여', '기타 권사': '여', '시무 안수집사': '남', '기타 안수집사': '남', 집사: '남여' });
export const FAITH_ROWS = Object.freeze({ '유아 세례': '유아세례교인', '아동 세례': '아동세례교인', '세례(입교)': '세례교인(입교인)' });
export const PRESENCE = Object.freeze(['초신자(새신자) 등록', '타 교인(및 이명) 등록', '장애 교인', '외국 교인', '1인 가구']);
export const SCHOOLS = Object.freeze(['영아부', '유아부', '유치부', '영유아유치(통합)', '초등 1학년', '초등 2학년', '초등 3학년', '초등 4학년', '초등 5학년', '초등 6학년', '초등 1~2학년', '초등 3~4학년', '초등 5~6학년',
  '저학년부(1-3학년)', '고학년부(4-6학년)', '아동부(통합)', '중등부', '고등부', '중고등부(통합)', '대학부', '청년부', '대학·청년부(통합)', '장년부(구역, 셀 등)', '노년부(노인학교)']);
export const FINANCE = Object.freeze({
  경상수입: ['십일조 헌금', '주일 헌금', '절기 헌금', '목적 헌금', '기타 헌금', '잡수입', '지원금'],
  경상지출: ['예배비', '국내선교비', '국외선교비', '교육비', '인건비', '봉사비', '운영관리비', '노회상회비', '행사비', '기타비용'],
  자본수입: ['차입금', '일시차입금', '적립금 인출', '건축헌금', '자산처분수입', '전기이월금'],
  자본지출: ['토지', '건물', '비품', '차량', '차입금 반환', '제적립예금', '차기이월금'],
});
export const FINANCE_EXTRA = Object.freeze(['다음해 예산', '재정지원 총액', '교내 장학금', '교외 장학금']);
export const ESTATE = Object.freeze(['교회본당', '부속건물', '대지']);
export const AGE_KEYS = Object.freeze([...Array.from({ length: 19 }, (_, a) => `${a}세`), ...[20, 30, 40, 50, 60, 70, 80].map(d => `${d}대`), '90대 이상']);
const SEX = ['남', '여'];
const cross = (prefix, names, tails) => names.flatMap(n => tails.map(t => `${prefix}.${n}.${t}`));

// 원장 문서의 기존 열과 겹치는 결산 항목
export const FINANCE_COLUMNS = Object.freeze({ '재정.교육비': '교육비', '재정.인건비': '인건비', '재정.운영관리비': '운영관리비', '재정.국내선교비': '국내선교비', '재정.국외선교비': '세계선교비' });
export const FINANCE_KEYS = Object.freeze(Object.values(FINANCE).flat().map(n => `재정.${n}`));
const TEXT_KEYS = new Set(BASIC_TEXT);
// 화면에서 직접 입력하는 칸
export const DETAIL_KEYS = Object.freeze([...Object.keys(CHOICES), ...BASIC_TEXT, ...cross('교역자', CLERGY, SEX), ...cross('현황', PRESENCE, SEX), '현황.평균출석',
  ...SCHOOLS.map(n => `학교.${n}.설치`), ...cross('학교', SCHOOLS, SEX), ...FINANCE_KEYS, ...FINANCE_EXTRA.map(n => `재정.${n}`), ...cross('부동산', ESTATE, ['기초', '연'])]);
// 총회 제출본에만 있는 칸(화면에서는 교인명부로 센다)
export const COUNT_KEYS = Object.freeze([...Object.entries(OFFICERS).flatMap(([n, s]) => [...s].map(x => `제직.${n}.${x}`)), ...cross('신급', Object.keys(FAITH_ROWS), SEX),
  ...AGE_KEYS.flatMap(a => ['전체', '세례', '원입'].flatMap(k => SEX.map(s => `연령.${a}.${k}.${s}`))), '세대수']);
const PHONES = new Set(['사택전화', 'FAX', '담임연락처']);

// 세부 칸 검사·정리. 빈칸과 숫자 0(제출본)은 저장하지 않는다. 모르는 칸은 버린다.
export function cleanFormValues(input, { counts = false, forbidden = () => false } = {}) {
  const out = {};
  for (const key of counts ? [...DETAIL_KEYS, ...COUNT_KEYS] : DETAIL_KEYS) {
    let v = String(input?.[key] ?? '').trim();
    if (!v) continue;
    const label = key.replaceAll('.', ' ');
    if (CHOICES[key]) { if (!CHOICES[key].includes(v)) return { error: `${label}은 ${CHOICES[key].join('·')} 중 하나입니다.` }; }
    else if (TEXT_KEYS.has(key)) { if (v.length > 120) return { error: `${label} 항목이 너무 깁니다.` }; if (forbidden(v, PHONES.has(key))) return { error: `${label}에 주민등록번호·계좌번호 형태는 넣을 수 없습니다.` }; }
    else if (key.endsWith('.설치')) { if (v !== '있음') continue; }
    else {
      v = v.replace(/[,\s원₩㎡명]/g, '');
      if (!(key.startsWith('부동산.') ? /^\d{1,9}(\.\d{1,2})?$/ : key.startsWith('재정.') ? /^\d{1,12}$/ : /^\d{1,6}$/).test(v)) return { error: `${label}은 숫자만 입력합니다.` };
      v = String(Number(v));
      if (counts && v === '0') continue;
    }
    out[key] = v;
  }
  return { values: out };
}
export const financeSum = (values, group) => FINANCE[group].reduce((n, k) => n + Number(String(values[`재정.${k}`] || '').replace(/[^\d]/g, '') || 0), 0);
export const hasFinance = values => FINANCE_KEYS.some(k => String(values?.[k] ?? '') !== '');

// ---- 총회 출력물(PDF) 읽기 ----
// pages: [{ width, items: [{ str, x, y, w }] }] — pdf.js 글자 조각. 굵은 글씨는 같은 글자가 겹쳐 두 번 들어 있다.
function linesOf(items) {
  const seen = [], rows = [];
  for (const i of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const str = i.str.trim();
    if (!str || seen.some(s => s.str === str && Math.abs(s.x - i.x) < 1.6 && Math.abs(s.y - i.y) < 1.6)) continue;
    const it = { ...i, str }; seen.push(it);
    const row = rows.find(r => Math.abs(r.y - i.y) < 3);
    if (row) row.items.push(it); else rows.push({ y: i.y, items: [it] });
  }
  return rows.map(r => {
    const cells = [];let end = -99;
    for (const i of r.items.sort((a, b) => a.x - b.x)) {
      const gap = i.x - end;
      if (gap > 7 || !cells.length) cells.push(i.str); else cells[cells.length - 1] += (gap > 1 ? ' ' : '') + i.str;
      end = i.x + i.w;
    }
    return { cells, text: cells.join(' '), tight: cells.join('').replace(/\s/g, '') };
  });
}
const squeeze = s => s.replace(/\s/g, '');
const ints = s => (s.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(n => n.replace(/,/g, ''));

export function parseAssemblyReport(pages) {
  const head = linesOf(pages[0]?.items || []);
  const year = Number(/주후(\d{4})년12월말기준/.exec(head.map(l => l.tight).join('|'))?.[1] || 0);
  if (!year || !head.some(l => /교세통계집계표/.test(l.tight))) throw new Error('총회 교세 통계 집계표 PDF가 아닙니다. 총회 홈페이지의 교세통계 출력 화면을 PDF로 저장한 파일을 골라 주세요.');
  const V = {}, basic = {}, printed = {}, notes = {};
  const put = (key, v) => { if (v && v !== '0') V[key] = v; };
  const checkedOption = (line, key) => { for (const c of CHOICES[key]) if (new RegExp(`(?:^|[□■]|구분|당회조직)${c}■`).test(line)) V[key] = c; };
  const sexes = (key, sex, nums) => [...sex].forEach((s, i) => put(`${key}.${s}`, nums[i]));
  const half = [];
  for (const p of pages.slice(0, 2)) { const mid = p.width / 2; half.push(linesOf(p.items.filter(i => i.x < mid)), linesOf(p.items.filter(i => i.x >= mid))); }
  const [left1, right1, left2 = [], right2 = []] = half;

  left1.forEach((l, n) => {
    const t = l.tight;
    for (const key of Object.keys(CHOICES)) if (t.startsWith(key)) checkedOption(t, key);
    if (t === '노회교회') { const c = left1[n + 1]?.cells || []; basic['노회·시찰'] = c[0] || ''; basic.교회명 = c.slice(1).join(' '); }
    let m;
    if ((m = /^교회창립(\d{4})년(\d{1,2})월(\d{1,2})일/.exec(t))) V.교회창립 = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    // 「교회주소」 이름표는 두 줄 주소의 가운데 높이에 있어 우편번호 줄과 주소 줄이 따로 잡힌다.
    if ((m = /^(?:교회주소)?\((\d{5})\)(.*)$/.exec(t))) { const rest = [l, left1[n + 1], left1[n + 2]].map(x => (x?.text || '').replace(/교회주소|\(\d{5}\)/g, '').trim()).find(x => x && !/^이메일/.test(x)); if (rest) basic.교회주소 = rest; }
    const value = l.cells.slice(1).join(' ').trim();
    if (l.cells[0] === '이메일' && value) V.이메일 = value;
    if (l.cells[0] === '홈페이지' && value) V.홈페이지 = value.replace(/\s/g, '');
    const phone = /^(?:전화)?(교회|사택|FAX)([\d-]{8,14})$/.exec(t);
    if (phone) { if (phone[1] === '교회') basic.교회전화 = phone[2]; else V[phone[1] === 'FAX' ? 'FAX' : '사택전화'] = phone[2]; }
    if (l.cells[0] === '성명' && value) basic.담임목사 = value;
    if (/^M\.P[\d-]+$/.test(t)) V.담임연락처 = t.slice(3);
    if (l.cells[0] === '구분' && value && !/^남\s*여/.test(value)) V.담임구분 = squeeze(value);
    for (const c of CLERGY) if (t.startsWith(`${squeeze(c)}수`)) sexes(`교역자.${c}`, '남여', ints(l.text.replace(/^\D+/, '')));
    for (const [name, sex] of Object.entries(OFFICERS)) if (new RegExp(`^${squeeze(name)}\\d`).test(t)) sexes(`제직.${name}`, sex, ints(l.text.replace(/^\D+/, '')));
  });

  for (const l of right1) {
    const t = l.tight, nums = ints(l.cells.slice(1).join(' '));
    const age = /^(\d{1,2})(세|대)(이상)?/.exec(t);
    if (age && nums.length >= 9) {
      const key = `연령.${age[1]}${age[2]}${age[1] === '90' ? ' 이상' : ''}`, n = nums.slice(-9);
      sexes(`${key}.전체`, '남여', n); sexes(`${key}.세례`, '남여', n.slice(3)); sexes(`${key}.원입`, '남여', n.slice(6));
    }
    if (t.startsWith('전체교인수총계')) printed.교인 = nums.slice(-9).map(Number);
    if (t.startsWith('교인세대수')) put('세대수', ints(t)[0]);
    for (const name of Object.keys(FAITH_ROWS)) if (t.startsWith(squeeze(name)) && nums.length === 3) sexes(`신급.${name}`, '남여', nums);
    for (const name of PRESENCE) if (t.startsWith(squeeze(name)) && nums.length >= 3) sexes(`현황.${name}`, '남여', nums.slice(-3));
    if (t.startsWith('주일장년예배평균출석')) put('현황.평균출석', nums.at(-1));
  }

  for (const l of left2) {
    const name = SCHOOLS.find(s => l.tight.startsWith(squeeze(s)) && /^[□■]/.test(l.tight.slice(squeeze(s).length)));
    if (!name) continue;
    const rest = l.text.slice(l.text.search(/[□■]/));
    if (rest.startsWith('■')) V[`학교.${name}.설치`] = '있음';
    sexes(`학교.${name}`, '남여', ints(rest));
  }

  const names = Object.values(FINANCE).flat();
  for (const l of right2) {
    const t = l.tight;
    let m;
    if ((m = /^\d{4}년도교회예산\D*([\d,]+)원/.exec(t))) put('재정.다음해 예산', m[1].replace(/,/g, ''));
    else if ((m = /^\d{4}년자립대상교회재정지원총액([\d,]+)원/.exec(t))) put('재정.재정지원 총액', m[1].replace(/,/g, ''));
    else if ((m = /^\d{4}년교(내|외)장학금지급총액([\d,]+)원/.exec(t))) put(`재정.교${m[1]} 장학금`, m[2].replace(/,/g, ''));
    else if ((m = /^수입총계([\d,]+)지출총계([\d,]+)$/.exec(t))) { printed.수입 = Number(m[1].replace(/,/g, '')); printed.지출 = Number(m[2].replace(/,/g, '')); }
    else {
      const estate = ESTATE.find(e => t.startsWith(e));
      if (estate && /m²|㎡|m2/.test(t)) { const n = ints(t.slice(estate.length).replace(/m[²2]|㎡/g, ' ')); put(`부동산.${estate}.기초`, n[0]); put(`부동산.${estate}.연`, n[1]); continue; }
      for (const pair of t.matchAll(/([가-힣]+)([\d,]+)/g)) { const name = names.find(n => squeeze(n) === pair[1]); if (name) put(`재정.${name}`, pair[2].replace(/,/g, '')); }
    }
  }

  const submitted = right2.map(l => /^제출일(\d{4})년(\d{1,2})월(\d{1,2})일/.exec(l.tight)).find(Boolean);
  for (const p of pages.slice(2)) {
    const lines = linesOf(p.items), all = lines.map(l => l.tight).join('|');
    const kind = /국내선교비지원현황/.test(all) ? '국내선교비 내역' : /(세계|해외)선교비지원현황/.test(all) ? '세계선교비 내역' : /개척교회/.test(all) ? '개척교회·부동산' : '';
    if (!kind) continue;
    const start = lines.findIndex(l => /^번호|^교회명/.test(l.tight));
    const rows = start < 0 ? [] : lines.slice(start + 1).map(l => {
      const c = [...l.cells];
      if (kind !== '개척교회·부동산') { if (!/^\d+$/.test(c[0])) return ''; c.shift(); }
      if (!c.some(x => x !== '-')) return '';
      // 연락처는 옮기지 않는다(개인정보 최소화). 금액에는 단위를 붙인다.
      const amount = c.length > 1 && /^[\d,]+$/.test(c.at(-1)) ? c.pop() : '';
      return [...c.filter(x => x !== '-' && !/^0\d{8,10}$/.test(x.replace(/-/g, ''))), amount && (kind === '개척교회·부동산' ? `개척비용 ${amount}` : `${Number(amount.replace(/,/g, '')).toLocaleString('ko-KR')}원`)].filter(Boolean).join(' · ');
    }).filter(Boolean);
    if (rows.length) notes[kind] = [notes[kind], ...rows].filter(Boolean).join('\n').slice(0, 300);
  }

  // 인쇄된 합계와 읽은 칸의 합을 맞춰 본다.
  const warnings = [], ageSum = k => AGE_KEYS.reduce((n, a) => n + SEX.reduce((m, s) => m + Number(V[`연령.${a}.${k}.${s}`] || 0), 0), 0);
  const income = financeSum(V, '경상수입') + financeSum(V, '자본수입'), spend = financeSum(V, '경상지출') + financeSum(V, '자본지출');
  if (!printed.교인 || printed.교인[2] !== ageSum('전체') || printed.교인[5] !== ageSum('세례') || printed.교인[8] !== ageSum('원입')) warnings.push('나이별 교인 수의 합이 인쇄된 총계와 다릅니다.');
  if (printed.수입 !== income) warnings.push('수입 항목의 합이 인쇄된 수입총계와 다릅니다.');
  if (printed.지출 !== spend) warnings.push('지출 항목의 합이 인쇄된 지출총계와 다릅니다.');
  return { year, submittedOn: submitted ? `${submitted[1]}-${submitted[2].padStart(2, '0')}-${submitted[3].padStart(2, '0')}` : '', values: V,
    columns: { ...basic, ...notes, '수입 결산액': String(printed.수입 ?? income), '지출 결산액': String(printed.지출 ?? spend) }, summary: { 교인: ageSum('전체'), 세례교인: ageSum('세례'), 수입: income, 지출: spend }, warnings };
}
