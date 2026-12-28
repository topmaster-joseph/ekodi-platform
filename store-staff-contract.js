// STORE-STAFF-CONTRACT-001: 단시간근로자 근로계약서 본문 만들기(순수 함수, 관리자 화면에 직렬화됨).
// 기재 항목은 근로기준법 제17조와 기간제법 제17조(근로일 및 근로일별 근로시간 포함)를 따른다.
// 서명·개인별 링크·보관은 공통 전자문서 엔진(cgma-edoc-api.js)이 맡는다.
export function createStaffContract(MIN_WAGE) {
  const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  const minutes = (t) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(t || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const h = (min) => Math.round(min / 60 * 100) / 100;
  const won = (n) => new Intl.NumberFormat('ko-KR').format(Number(n)) + '원';
  const date = (d) => { const [y, m, dd] = d.split('-').map(Number); return y + '년 ' + m + '월 ' + dd + '일'; };
  function build(c) {
    const errors = [], warnings = [], rows = []; let total = 0;
    const need = [['employer_name', '사업체명'], ['employer_rep', '사업주 이름'], ['employer_address', '사업장 주소'], ['worker_name', '직원 이름'], ['start', '근로 시작일'], ['place', '근무 장소'], ['duty', '맡은 일'], ['wage', '시급'], ['pay_day', '임금 지급일'], ['holiday', '주휴일']];
    for (const [k, l] of need) if (!String(c[k] ?? '').trim()) errors.push(l + '을(를) 넣어 주세요.');
    if (c.end && c.start && c.end < c.start) errors.push('계약 종료일이 시작일보다 빠릅니다.');
    DAYS.forEach((name, i) => {
      const d = (c.days || [])[i] || {}; if (!d.start && !d.end) return;
      const a = minutes(d.start), b = minutes(d.end), rest = Number(d.rest || 0);
      if (a == null || b == null || a === b || !Number.isInteger(rest) || rest < 0) { errors.push(name + '요일 근무 시각을 확인해 주세요.'); return; }
      const span = (b > a ? b : b + 1440) - a, work = span - rest;
      if (work <= 0) { errors.push(name + '요일 쉬는 시간이 근무보다 깁니다.'); return; }
      total += work; rows.push('  · ' + name + '요일  ' + d.start + ' ~ ' + (b > a ? '' : '다음 날 ') + d.end + '  (휴게 ' + rest + '분, 근로 ' + h(work) + '시간)');
      if (rest < (work >= 480 ? 60 : work >= 240 ? 30 : 0)) warnings.push(name + '요일: 4시간 일하면 30분, 8시간 일하면 1시간 이상 쉬는 시간을 주어야 합니다.');
      if (c.minor && work > 420) errors.push(name + '요일: 18세 미만은 하루 7시간까지 일할 수 있습니다.');
      if (c.minor && (b <= a || b > 1320 || a < 360)) errors.push(name + '요일: 18세 미만의 밤 10시부터 아침 6시 사이 근로는 별도 인가가 필요합니다.');
    });
    if (!rows.length) errors.push('일하는 요일과 시각을 넣어 주세요.');
    const weekly = h(total);
    if (weekly > 52) errors.push('주 근로시간이 너무 깁니다.');
    else if (weekly > 40) warnings.push('주 40시간을 넘습니다. 연장근로 기준을 확인해 주세요.');
    if (c.minor && weekly > 35) errors.push('18세 미만은 주 35시간까지 일할 수 있습니다.');
    if (c.minor && (!String(c.guardian_name || '').trim() || !String(c.guardian_relation || '').trim())) errors.push('18세 미만은 보호자 이름과 관계가 필요합니다.');
    const wage = Number(c.wage), year = Number(String(c.start || '').slice(0, 4)), known = Object.keys(MIN_WAGE).map(Number).filter((y) => y <= year).pop(), min = MIN_WAGE[known];
    if (c.wage && (!Number.isInteger(wage) || wage <= 0)) errors.push('시급은 숫자로 넣어 주세요.');
    else if (min && wage < min) errors.push(known + '년 최저시급 ' + won(min) + '보다 낮습니다.');
    if (errors.length) return { errors, warnings, weekly, text: '' };
    if (!c.employer_biz_no) warnings.push('사업자번호가 비어 있습니다. 「직원」 탭의 사업자 정보에서 등록해 주세요.');
    const employer = c.employer_name.trim(), worker = c.worker_name.trim(), insurance = (c.insurance || []).join(', ');
    const text = [
      '근로계약서 (단시간근로자)', '',
      employer + ' 대표 ' + c.employer_rep.trim() + '(이하 "사업주")와 ' + worker + '(이하 "근로자")는 다음과 같이 근로계약을 맺는다.', '',
      '1. 근로계약기간', '  ' + date(c.start) + '부터 ' + (c.end ? date(c.end) + '까지' : '(기간을 정하지 않음)'), '',
      '2. 근무 장소', '  ' + c.place.trim(), '',
      '3. 맡은 일', '  ' + c.duty.trim(), '',
      '4. 근로일과 근로일별 근로시간', ...rows, '  · 1주 근로시간 합계 ' + weekly + '시간', '',
      '5. 휴일', '  · 주휴일은 매주 ' + c.holiday + '요일로 한다.',
      weekly >= 15 ? '  · 1주 동안 약속한 근로일을 모두 출근하면 주휴일을 유급으로 한다.' : '  · 1주 근로시간이 15시간 미만이므로 주휴수당은 발생하지 않는다.', '',
      '6. 임금', '  · 시급 ' + won(wage), weekly >= 15 ? '  · 주휴수당: 1주 근로시간 ÷ 40 × 8 × 시급(1일 8시간분 한도)' : '', '  · 상여금과 그 밖의 수당: ' + (String(c.allowance || '').trim() || '없음'),
      '  · 약속한 시간을 넘긴 근로, 야간근로, 휴일근로의 가산임금은 관계 법령에 따른다.', '  · 임금 지급일: 매월 ' + c.pay_day + '일(휴일이면 그 전날)', '  · 지급 방법: ' + (c.pay_method || '근로자 명의 계좌로 입금'), '',
      '7. 연차유급휴가', '  근로기준법에서 정하는 바에 따른다.', '',
      '8. 사회보험', '  ' + (insurance ? insurance + ' 가입' : '관계 법령의 가입 기준에 따른다.'), '',
      '9. 근로계약서 교부', '  사업주는 이 계약서를 근로자에게 교부한다. 근로자는 서명 링크에서 계약서를 다시 보거나 인쇄·저장할 수 있다.', '',
      '10. 성실한 이행', '  사업주와 근로자는 근로계약, 취업규칙을 지키고 성실하게 이행한다.', '',
      '11. 그 밖의 사항', '  ' + (String(c.extra || '').trim() || '이 계약에 정하지 않은 사항은 근로기준법 등 관계 법령에 따른다.'), '',
      c.minor ? '[보호자 동의] 보호자 ' + c.guardian_name.trim() + '(' + c.guardian_relation.trim() + ')은 근로자가 이 계약에 따라 근무하는 데 동의한다. 가족관계증명서는 사업장에 따로 갖추어 둔다.\n' : '',
      '사업주  ' + employer + ' / 대표 ' + c.employer_rep.trim() + ' / ' + c.employer_address.trim() + (c.employer_phone ? ' / ' + c.employer_phone.trim() : '') + (c.employer_biz_no ? ' / 사업자등록번호 ' + c.employer_biz_no : ''),
      '근로자  ' + worker + (c.worker_address ? ' / ' + c.worker_address.trim() : '') + (c.worker_phone ? ' / ' + c.worker_phone.trim() : ''),
    ].filter((line, i, all) => !(line === '' && all[i - 1] === '')).join('\n');
    const signers = [{ role_title: '근로자', signer_name: worker }, ...(c.minor ? [{ role_title: '보호자', signer_name: c.guardian_name.trim() }] : []), { role_title: '사업주', signer_name: c.employer_rep.trim() }];
    return { errors, warnings, weekly, text, signers, title: '근로계약서 · ' + worker + ' · ' + c.start, summary: '주 ' + weekly + '시간 · 시급 ' + won(wage) + ' · ' + c.start + '부터' };
  }
  return { DAYS, build };
}
