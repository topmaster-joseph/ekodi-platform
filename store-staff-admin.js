// STORE-STAFF-PAYROLL-001: 매장 사이트관리 「직원 · 급여」.
// createStaffPayroll/mountStaffPanel are serialised into the store admin browser script
// (Function.prototype.toString), so each function must be self-contained.

// 계산 규칙(순수 함수). 고용노동부 고시 최저임금: 2027년 시급 10,700원(2026-08-05 고시).
export function createStaffPayroll() {
  const MIN_WAGE = { 2024: 9860, 2025: 10030, 2026: 10320, 2027: 10700 };
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);
  const utc = (date) => { const [y, m, d] = String(date).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const addDays = (date, n) => new Date(utc(date).getTime() + n * 86400000).toISOString().slice(0, 10);
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  // 0=월 … 6=일
  const weekday = (date) => (utc(date).getUTCDay() + 6) % 7;
  const round2 = (n) => Math.round(n * 100) / 100;
  function wageOn(staff, date) {
    let wage = 0;
    for (const row of (staff.wages || []).slice().sort((a, b) => (a.from < b.from ? -1 : 1))) if (row.from <= date) wage = Number(row.wage);
    return wage;
  }
  // 주휴: 월~일 한 주, 그 주 일요일이 속한 달에 넣는다. 약정 주당시간이 있으면 그 시간, 없으면 실제 근무시간이 기준.
  function holidayWeeks(staff, y, m) {
    const out = [];
    for (let d = 1; d <= daysIn(y, m); d++) {
      const sunday = iso(y, m, d);
      if (weekday(sunday) !== 6) continue;
      let worked = 0;
      for (let i = 0; i < 7; i++) worked += Number(staff.shifts?.[addDays(sunday, -i)] || 0);
      const contract = staff.weekly_hours == null || staff.weekly_hours === '' ? null : Number(staff.weekly_hours);
      const basis = contract == null ? worked : contract;
      if (!worked || basis < 15) continue;
      const hours = round2(Math.min(basis, 40) / 40 * 8);
      out.push({ sunday, worked: round2(worked), hours, amount: hours * wageOn(staff, sunday), check: contract != null && worked < contract });
    }
    return out;
  }
  function month(staff, y, m) {
    const key = y + '-' + pad(m), saved = staff.months?.[key] || {}, last = iso(y, m, daysIn(y, m));
    let hours = 0, base = 0, noWage = false;
    for (let d = 1; d <= daysIn(y, m); d++) {
      const date = iso(y, m, d), h = Number(staff.shifts?.[date] || 0);
      if (!h) continue;
      const wage = wageOn(staff, date);
      if (!wage) noWage = true;
      hours += h; base += h * wage;
    }
    const wage = wageOn(staff, last), adjustHours = Number(saved.adjust_hours || 0), adjustAmount = Number(saved.adjust_amount || 0);
    if (adjustHours && !wage) noWage = true;
    const weeks = staff.weekly_holiday_pay === false ? [] : holidayWeeks(staff, y, m);
    const basePay = Math.round(base), adjustPay = Math.round(adjustHours * wage) + adjustAmount;
    const holidayPay = Math.round(weeks.reduce((a, w) => a + w.amount, 0));
    const gross = Math.max(0, basePay + adjustPay + holidayPay);
    const deduction = Math.floor(gross * Number(staff.deduction_rate || 0) / 100 / 10) * 10;
    const min = MIN_WAGE[y] || null;
    return { key, hours: round2(hours), adjustHours, totalHours: round2(hours + adjustHours), wage, basePay, adjustAmount, adjustPay,
      holidayPay, holidayHours: round2(weeks.reduce((a, w) => a + w.hours, 0)), weeks, checkWeeks: weeks.filter((w) => w.check).length,
      gross, deduction, net: gross - deduction, noWage, belowMinimum: Boolean(min && wage && wage < min), minWage: min,
      paidOn: saved.paid_on || '', paidAmount: saved.paid_amount ?? null, note: saved.note || '' };
  }
  // 구글시트·엑셀 월별 표 붙여넣기: 「4월」 제목 → 월~일 (날짜, 시간) 7쌍. 요일이 맞는 연도를 찾아 넣고, 못 찾으면 그 달은 넣지 않는다.
  function parseSheet(text, years = [2023, 2024, 2025, 2026, 2027]) {
    const blocks = []; let block = null, offset = 0;
    for (const line of String(text || '').replace(/\r/g, '').split('\n')) {
      const cells = line.split('\t').map((c) => c.trim().replace(/^"|"$/g, ''));
      const title = cells.findIndex((c) => /^\d{1,2}월$/.test(c));
      if (title >= 0) { block = { month: parseInt(cells[title], 10), pairs: [], adjustHours: 0, bad: 0 }; blocks.push(block); offset = title; continue; }
      if (!block) continue;
      const head = cells.findIndex((c, i) => c === '월' && cells[i + 1] === '시간');
      if (head >= 0) { offset = head; continue; }
      const plus = /([\d.]+)\s*시간\s*더해서/.exec(line); if (plus) block.adjustHours = Number(plus[1]);
      if (cells[offset] === '합계') continue;
      for (let k = 0; k < 7; k++) {
        const day = cells[offset + k * 2] || '', value = cells[offset + k * 2 + 1] || '';
        if (!/^\d{1,2}$/.test(day) || Number(day) < 1 || Number(day) > 31) continue;
        if (value && !(/^\d{1,2}(\.\d{1,2})?$/.test(value) && Number(value) <= 24)) { block.bad++; continue; }
        block.pairs.push({ day: Number(day), column: k, hours: value === '' ? null : Number(value) });
      }
    }
    return blocks.map((b) => {
      const year = b.month >= 1 && b.month <= 12 && b.pairs.length ? years.find((y) => b.pairs.every((p) => p.day <= daysIn(y, b.month) && weekday(iso(y, b.month, p.day)) === p.column)) : undefined;
      const entries = year ? b.pairs.filter((p) => p.hours != null).map((p) => ({ date: iso(year, b.month, p.day), hours: p.hours })) : [];
      return { year: year || null, month: b.month, entries, bad: b.bad, adjustHours: b.adjustHours, hours: round2(entries.reduce((a, e) => a + e.hours, 0)) };
    });
  }
  return { MIN_WAGE, pad, iso, addDays, daysIn, weekday, wageOn, month, parseSheet };
}

export function mountStaffPanel(ctx) {
  const { root, rpc, esc, setState, slug, storeName, pay, contract, accessToken, shared } = ctx;
  const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  const won = (n) => new Intl.NumberFormat('ko-KR').format(Math.round(Number(n || 0))) + '원';
  const hrs = (n) => new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 }).format(Number(n || 0)) + '시간';
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const s = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)), tab: 'hours', staffId: '', editId: '', data: null, dirty: false, parsed: null, clock: null, clockId: '', docs: null, form: null, employers: [] };
  const EMPLOYERS = [['bbqcg', 'BBQ 무안청계점'], ['pizzamaru', '피자마루 목포대점']];
  const employerOf = (key) => s.employers.find((e) => e.employer_key === key) || { employer_key: key, name: (EMPLOYERS.find((e) => e[0] === key) || EMPLOYERS[0])[1], representative: '', biz_no: '', address: '', phone: '' };
  const employerSelect = (key) => '<select name="employer_key">' + EMPLOYERS.map(([k]) => '<option value="' + k + '"' + (k === key ? ' selected' : '') + '>' + esc(employerOf(k).name) + '</option>').join('') + '</select>';
  // 사업자등록번호 검증(국세청 검증식). 잘못 적은 번호가 계약서에 들어가지 않게 한다.
  const bizNo = (t) => { const d = String(t || '').replace(/\D/g, ''); if (d.length !== 10) return ''; const w = [1, 3, 7, 1, 3, 7, 1, 3, 5]; const sum = w.reduce((a, n, i) => a + n * Number(d[i]), 0) + Math.floor(5 * Number(d[8]) / 10); return (10 - sum % 10) % 10 === Number(d[9]) ? d.slice(0, 3) + '-' + d.slice(3, 5) + '-' + d.slice(5) : ''; };
  const EDOC = '/api/workspace-edocs/bbqcg', DOC_KIND = '근로계약서', CLOCK_URL = 'https://ekodi.kr/bbqcg/clock?k=';
  const ERR = { month_already_paid: '지급완료로 표시한 달입니다. 급여 탭에서 지급 표시를 먼저 풀어 주세요.', store_owner_or_admin_required: shared ? '비비큐와 피자마루의 공동 근무표입니다. 비비큐 무안청계점 관리자로 로그인해야 볼 수 있습니다.' : '이 매장 관리자만 볼 수 있습니다.', invalid_time: '출근과 퇴근 시각을 확인해 주세요.',
    resident_number_not_allowed: '주민등록번호는 저장하지 않습니다. 메모에서 지워 주세요.', wage_from_required: '시급 적용 시작일을 넣어 주세요.', name_required: '이름을 넣어 주세요.' };
  const message = (e) => ERR[e.message] || ('저장하거나 불러오지 못했습니다. ' + (e.message || ''));
  const staffList = () => s.data?.staff || [];
  const current = () => staffList().find((x) => x.id === s.staffId) || null;
  const visible = () => staffList().filter((x) => { const m = pay.month(x, s.year, s.month); return x.status === 'active' || m.totalHours || m.paidOn; });
  const monthKey = () => s.year + '-' + pay.pad(s.month);
  const notice = (text, bad) => { const el = root.querySelector('[data-staff-notice]'); if (el) { el.textContent = text; el.dataset.bad = bad ? '1' : ''; el.hidden = !text; } };
  async function load(text) {
    setState('직원 근무 확인 중');
    try {
      const [data, clock, employers] = await Promise.all([rpc('store_staff_year_snapshot', { p_slug: slug, p_year: s.year }), rpc('store_clock_admin_snapshot', { p_slug: slug, p_month: monthKey() }).catch(() => null), rpc('store_employers_snapshot', { p_slug: slug }).catch(() => [])]);
      s.data = data; s.clock = clock; s.employers = employers || [];
    } catch (e) { if (s.data) throw e; root.innerHTML = '<div class="empty"><strong>직원 · 급여를 열 수 없습니다.</strong>' + esc(message(e)) + '</div>'; setState('확인 필요', 'warn'); return; }
    if (s.tab === 'contract') await loadDocs();
    if (!current()) s.staffId = (staffList().find((x) => x.status === 'active') || staffList()[0] || {}).id || '';
    if (!staffList().length) s.tab = 'staff';
    s.dirty = false; draw(); setState('직원 · 급여', 'live'); if (text) notice(text);
  }
  async function act(button, work, done) {
    if (button) button.disabled = true;
    try { await work(); await load(done); } catch (e) { notice(message(e), true); setState('확인 필요', 'warn'); if (button) button.disabled = false; }
  }
  const leave = () => !s.dirty || confirm('저장하지 않은 근무시간이 있습니다. 저장하지 않고 이동할까요?');

  function hoursView() {
    const staff = current(); if (!staff) return '<div class="empty"><strong>등록된 직원이 없습니다.</strong>「직원」 탭에서 먼저 등록해 주세요.</div>';
    const m = pay.month(staff, s.year, s.month), locked = Boolean(m.paidOn), total = pay.daysIn(s.year, s.month), lead = pay.weekday(pay.iso(s.year, s.month, 1));
    let cells = DAYS.map((d) => '<b class="staff-dow">' + d + '</b>').join('') + '<span class="staff-pad"></span>'.repeat(lead);
    for (let d = 1; d <= total; d++) {
      const date = pay.iso(s.year, s.month, d), value = staff.shifts[date];
      cells += '<label class="staff-day"' + (date === today ? ' data-today="1"' : '') + '><span>' + d + '</span><input inputmode="decimal" data-shift="' + date + '" value="' + esc(value ? String(Number(value)) : '') + '" aria-label="' + d + '일 근무시간"' + (locked ? ' disabled' : '') + '></label>';
    }
    return '<div class="staff-chips">' + staffList().filter((x) => x.status === 'active' || x.id === s.staffId || Object.keys(x.shifts).some((k) => k.startsWith(monthKey()))).map((x) => '<button type="button" data-pick="' + x.id + '" aria-pressed="' + (x.id === s.staffId) + '">' + esc(x.name) + '</button>').join('') + '</div>'
      + (locked ? '<div class="note">' + esc(m.paidOn) + ' 지급완료한 달이라 잠겨 있습니다.</div>' : '')
      + '<div class="staff-cal">' + cells + '</div>'
      + '<div class="staff-bar"><strong data-hours-total>합계 ' + hrs(m.hours) + '</strong><button type="button" class="button primary" data-save-hours' + (locked ? ' disabled' : '') + '>근무시간 저장</button></div>'
      + (locked ? '' : '<details class="staff-more"><summary>요일별로 한꺼번에 채우기</summary><div class="staff-week">' + DAYS.map((d, i) => '<label>' + d + '<input inputmode="decimal" data-fill="' + i + '"></label>').join('') + '</div><button type="button" class="button" data-fill-go>빈 날짜에 채우기</button></details>')
      + '<details class="staff-more"' + (s.parsed ? ' open' : '') + '><summary>기존 구글시트에서 옮기기</summary><p>시트에서 ' + esc(staff.name) + ' 탭의 표 전체를 복사해 아래에 붙여넣으세요. 여러 달을 한 번에 넣을 수 있고, 연도는 날짜와 요일로 자동 확인합니다.</p><textarea data-paste rows="4" aria-label="시트 붙여넣기"></textarea><button type="button" class="button" data-paste-check>내용 확인</button><div data-paste-result></div></details>';
  }
  function payView() {
    const list = visible(), rows = list.map((x) => ({ x, m: pay.month(x, s.year, s.month) }));
    const sum = (k) => rows.reduce((a, r) => a + r.m[k], 0), cost = sum('gross'), sales = Number(s.data.sales?.[monthKey()] || 0);
    const cards = rows.map(({ x, m }) => {
      const flags = [m.noWage ? '시급 미등록 근무 있음' : '', m.belowMinimum ? s.year + '년 최저임금 ' + won(m.minWage) + '보다 낮음' : '', m.checkWeeks ? '약정보다 적게 일한 주 ' + m.checkWeeks + '번 · 결근이면 주휴 제외' : '',
        m.paidOn && m.paidAmount !== m.net ? '지급액과 현재 계산액이 다름' : ''].filter(Boolean);
      return '<article class="staff-pay" data-staff="' + x.id + '"><header><strong>' + esc(x.name) + ' <small>' + esc(employerOf(x.employer_key).name) + '</small></strong><span class="tag ' + (m.paidOn ? 'live' : '') + '">' + (m.paidOn ? esc(m.paidOn) + ' 지급' : '미지급') + '</span></header>'
        + '<dl><div><dt>근무 ' + hrs(m.hours) + ' · 시급 ' + won(m.wage) + '</dt><dd>' + won(m.basePay) + '</dd></div>'
        + '<div><dt>주휴수당 예상 ' + (m.weeks.length ? m.weeks.length + '주 · ' + hrs(m.holidayHours) : x.weekly_holiday_pay === false ? '계산 안 함' : '해당 없음') + '</dt><dd>' + won(m.holidayPay) + '</dd></div>'
        + (m.adjustPay ? '<div><dt>조정' + (m.adjustHours ? ' ' + hrs(m.adjustHours) : '') + (m.note ? ' · ' + esc(m.note) : '') + '</dt><dd>' + won(m.adjustPay) + '</dd></div>' : '')
        + (m.deduction ? '<div><dt>공제 ' + Number(x.deduction_rate) + '%</dt><dd>-' + won(m.deduction) + '</dd></div>' : '')
        + '<div class="staff-net"><dt>지급할 금액</dt><dd>' + won(m.net) + '</dd></div>' + (m.paidOn ? '<div><dt>지급한 금액</dt><dd>' + won(m.paidAmount) + '</dd></div>' : '') + '</dl>'
        + flags.map((f) => '<p class="staff-flag">' + esc(f) + '</p>').join('')
        + (m.paidOn ? '' : '<div class="staff-adjust"><label>시간 조정<input inputmode="decimal" name="adjust_hours" value="' + (m.adjustHours || '') + '" placeholder="예: 4"></label><label>금액 조정<input inputmode="numeric" name="adjust_amount" value="' + (m.adjustAmount || '') + '" placeholder="예: 10000"></label><label>사유<input name="note" maxlength="200" value="' + esc(m.note) + '"></label><button type="button" class="button" data-adjust>조정 저장</button></div>')
        + '<div class="staff-actions">' + (m.paidOn ? '<button type="button" class="button" data-unpay>지급 표시 풀기</button>' : '<button type="button" class="button primary" data-pay' + (m.noWage || !m.net ? ' disabled' : '') + '>지급완료 표시</button>') + '<button type="button" class="button" data-slip>임금명세서 인쇄</button></div></article>';
    }).join('');
    return '<div class="staff-kpi"><div><small>이달 인건비</small><strong>' + won(cost) + '</strong></div><div><small>근무시간</small><strong>' + hrs(sum('totalHours')) + '</strong></div><div><small>매출 대비 인건비</small><strong>' + (sales ? (cost / sales * 100).toFixed(1) + '%' : '매출 입력 필요') + '</strong></div></div>'
      + '<p class="staff-split">' + EMPLOYERS.map(([k]) => { const part = rows.filter((r) => r.x.employer_key === k); return '<span>' + esc(employerOf(k).name) + ' <strong>' + won(part.reduce((a, r) => a + r.m.gross, 0)) + '</strong> · ' + part.length + '명</span>'; }).join('') + '</p>'
      + '<form class="staff-sales" data-sales><label>이달 매출' + (shared ? '(두 매장 합계)' : '') + '<input inputmode="numeric" name="sales" value="' + (sales || '') + '" placeholder="원"></label><button class="button">매출 저장</button><button type="button" class="button" data-csv>엑셀용 내려받기</button></form>'
      + (cards || '<div class="empty"><strong>이달 근무 기록이 없습니다.</strong></div>')
      + '<p class="staff-foot">세전 예상 금액입니다. 야간·연장 가산수당과 4대보험료는 자동 계산하지 않으니 금액 조정에 넣어 주세요. 주휴수당은 주 15시간 이상이고 약속한 날 모두 출근한 주에 생깁니다.</p>';
  }
  function staffView() {
    const e = staffList().find((x) => x.id === s.editId) || null, v = (k) => esc(e?.[k] ?? ''), nowWage = e ? pay.wageOn(e, today) : 0;
    const soon = pay.addDays(today, 30);
    const list = staffList().map((x) => { const wage = pay.wageOn(x, today), warn = x.status !== 'active' ? [] : [!x.contract_signed_on ? '근로계약서 확인' : '', !x.health_cert_expires_on ? '보건증 날짜 없음' : x.health_cert_expires_on < today ? '보건증 만료' : x.health_cert_expires_on <= soon ? '보건증 만료 임박' : ''].filter(Boolean);
      return '<div class="service-row"><div><strong>' + esc(x.name) + (x.status === 'left' ? ' · 퇴사' : '') + '</strong><p>' + esc([employerOf(x.employer_key).name, x.duty, wage ? '시급 ' + won(wage) : '시급 미등록', ...warn].filter(Boolean).join(' · ')) + '</p></div><button type="button" class="button" data-edit="' + x.id + '">수정</button></div>'; }).join('');
    const f = (label, name, type, extra = '') => '<label class="site-field"><strong>' + label + '</strong><input name="' + name + '" type="' + type + '" value="' + v(name) + '" ' + extra + '></label>';
    const biz = '<details class="staff-more"' + (s.employers.some((x) => !x.biz_no) ? ' open' : '') + '><summary>사업자 정보</summary><p>근로계약서와 임금명세서에 들어갑니다. 한 번만 등록하면 됩니다.</p>' + s.employers.map((x) => { const g = (l, n, extra = '') => '<label class="site-field"><strong>' + l + '</strong><input name="' + n + '" value="' + esc(x[n] || '') + '" ' + extra + '></label>';
      return '<form data-employer="' + x.employer_key + '"><h2>' + esc(x.name) + '</h2><div class="site-grid">' + g('상호(사업자등록증 기준)', 'name', 'required maxlength="60"') + g('사업자번호', 'biz_no', 'inputmode="numeric" placeholder="000-00-00000"') + g('대표자', 'representative', 'required maxlength="40"') + g('주소', 'address', 'maxlength="200"') + g('전화', 'phone', 'maxlength="30"') + '</div><div class="staff-actions"><button class="button">사업자 정보 저장</button></div></form>'; }).join('') + '</details>';
    return biz + '<div class="service-list">' + list + '</div><form data-staff-form><h2>' + (e ? esc(e.name) + ' 수정' : '직원 추가') + '</h2><div class="site-grid">'
      + f('이름', 'name', 'text', 'required maxlength="40"') + '<label class="site-field"><strong>소속 사업자</strong>' + employerSelect(e?.employer_key || (slug === 'pizzamaru' ? 'pizzamaru' : 'bbqcg')) + '</label>' + f('맡은 일', 'duty', 'text', 'maxlength="40" placeholder="예: 홀, 주방, 배달"')
      + '<label class="site-field"><strong>시급(원)' + (nowWage ? ' · 현재 ' + won(nowWage) : '') + '</strong><input name="hourly_wage" inputmode="numeric" ' + (nowWage ? 'placeholder="바뀔 때만 입력"' : 'required placeholder="예: 10700"') + '></label>'
      + '<label class="site-field"><strong>시급 적용 시작일</strong><input name="wage_from" type="date" value="' + (e ? '' : today) + '"></label>'
      + f('약정 주당 근무시간', 'weekly_hours', 'text', 'inputmode="decimal" placeholder="비우면 실제 근무시간 기준"')
      + '<label class="site-field"><strong>주휴수당</strong><select name="weekly_holiday_pay"><option value="true">자동 계산</option><option value="false"' + (e?.weekly_holiday_pay === false ? ' selected' : '') + '>계산 안 함</option></select></label>'
      + '<label class="site-field"><strong>공제율(%)</strong><input name="deduction_rate" inputmode="decimal" value="' + esc(e ? String(Number(e.deduction_rate)) : '0') + '"></label>'
      + f('입사일', 'started_on', 'date') + f('근로계약서 작성일', 'contract_signed_on', 'date') + f('보건증 만료일', 'health_cert_expires_on', 'date')
      + '<label class="site-field"><strong>상태</strong><select name="status"><option value="active">근무 중</option><option value="left"' + (e?.status === 'left' ? ' selected' : '') + '>퇴사</option></select></label>' + f('퇴사일', 'ended_on', 'date')
      + '<label class="site-field"><strong>메모</strong><input name="memo" maxlength="300" value="' + v('memo') + '" placeholder="주민번호·계좌번호는 적지 마세요"></label></div><div class="staff-actions"><button class="button primary">저장</button>' + (e ? '<button type="button" class="button" data-new>새 직원 추가</button>' : '') + '</div></form>'
      + '<p class="staff-foot">지난 근무를 옮길 때는 시급 적용 시작일을 처음 일한 날로 넣고, 시급이 바뀐 날마다 새 시급을 한 번씩 더 저장하세요.</p>'
      + (e && e.wages.length ? '<p class="staff-foot">시급 기록: ' + e.wages.map((w) => esc(w.from) + '부터 ' + won(w.wage)).join(' · ') + '</p>' : '');
  }
  function yearRows() {
    return Array.from({ length: 12 }, (_, i) => { const parts = staffList().map((x) => pay.month(x, s.year, i + 1)); const cost = parts.reduce((a, m) => a + m.gross, 0), sales = Number(s.data.sales?.[s.year + '-' + pay.pad(i + 1)] || 0); return { month: i + 1, parts, hours: parts.reduce((a, m) => a + m.totalHours, 0), cost, sales }; });
  }
  function yearView() {
    const rows = yearRows(), total = rows.reduce((a, r) => a + r.cost, 0);
    return '<div class="table-wrap"><table><thead><tr><th>월</th>' + staffList().map((x) => '<th>' + esc(x.name) + '</th>').join('') + '<th>시간 합계</th><th>인건비</th><th>매출 대비</th></tr></thead><tbody>'
      + rows.map((r) => '<tr><td>' + r.month + '월</td>' + r.parts.map((m) => '<td>' + (m.totalHours || '—') + '</td>').join('') + '<td>' + hrs(r.hours) + '</td><td>' + won(r.cost) + '</td><td>' + (r.sales ? (r.cost / r.sales * 100).toFixed(1) + '%' : '—') + '</td></tr>').join('')
      + '<tr><td><strong>합계</strong></td>' + staffList().map((_, i) => '<td>' + Math.round(rows.reduce((a, r) => a + r.parts[i].totalHours, 0) * 100) / 100 + '</td>').join('') + '<td>' + hrs(rows.reduce((a, r) => a + r.hours, 0)) + '</td><td>' + won(total) + '</td><td></td></tr></tbody></table></div>';
  }
  // ---- QR 출퇴근 ----
  const kst = (v, o) => new Date(v).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', ...o });
  const clockTime = (v) => kst(v, { month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const inputTime = (v) => v ? new Date(v).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16).replace(' ', 'T') : '';
  const nameOf = (id) => staffList().find((x) => x.id === id)?.name || '직원';
  const REASON = { no_clock_out: '퇴근을 찍지 않았습니다', manual_hours: '직접 적은 시간이 이미 있습니다', month_paid: '지급완료한 달입니다', too_long: '근무시간이 너무 깁니다' };
  const waiting = () => (s.clock?.links || []).filter((l) => l.status === 'pending').length + (s.clock?.clocks || []).filter((c) => c.state === 'check').length;
  const clockEditor = (c) => '<div class="staff-clock-edit" data-clock="' + c.id + '"><label>출근<input type="datetime-local" name="in" value="' + inputTime(c.in) + '"></label><label>퇴근<input type="datetime-local" name="out" value="' + inputTime(c.out) + '"></label><button type="button" class="button primary" data-clock-mode="apply">이 시각으로 반영</button>'
    + (c.state === 'check' && c.out ? '<button type="button" class="button" data-clock-mode="keep">적어 둔 시간 유지</button>' : '') + '<button type="button" class="button" data-clock-mode="void">기록 지우기</button></div>';
  function clockView() {
    if (!s.clock) return '<div class="empty"><strong>출퇴근 기록을 불러오지 못했습니다.</strong>잠시 후 새로고침해 주세요.</div>';
    const links = s.clock.links, clocks = s.clock.clocks, active = staffList().filter((x) => x.status === 'active'), pending = links.filter((l) => l.status === 'pending'), check = clocks.filter((c) => c.state === 'check'), open = clocks.filter((c) => c.state === 'open'), rest = clocks.filter((c) => c.state === 'done' || c.state === 'kept');
    const row = (c, extra) => '<div class="service-row"><div><strong>' + esc(nameOf(c.staff_id)) + '</strong><p>' + esc(clockTime(c.in) + ' ~ ' + (c.out ? clockTime(c.out) + ' · ' + hrs(c.hours) : '') + extra) + '</p></div>' + (c.state === 'check' ? '' : '<button type="button" class="button" data-clock-edit="' + c.id + '">수정</button>') + '</div>' + (c.state === 'check' || s.clockId === c.id ? clockEditor(c) : '');
    return (pending.length ? '<section><h2>직원 연결 요청</h2>' + pending.map((l) => '<div class="staff-clock-edit" data-link="' + l.user_id + '"><p><strong>' + esc(l.name) + '</strong> ' + esc(l.email) + '</p><label>직원<select>' + '<option value="">선택</option>' + active.map((x) => '<option value="' + x.id + '"' + (x.name.replace(/\s/g, '') === l.name.replace(/\s/g, '') ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></label><button type="button" class="button primary" data-link-ok>연결</button><button type="button" class="button" data-link-no>거절</button></div>').join('') + '</section>' : '')
      + (check.length ? '<section><h2>확인 필요</h2>' + check.map((c) => row(c, ' · ' + (REASON[c.reason] || '확인 필요'))).join('') + '</section>' : '')
      + (open.length ? '<section><h2>지금 근무 중</h2><div class="service-list">' + open.map((c) => row(c, '근무 중')).join('') + '</div></section>' : '')
      + '<section class="staff-qr"><div data-qr aria-label="출퇴근 QR"></div><div><h2>매장 출퇴근 QR</h2><p>찍으면 출근, 퇴근할 때 다시 찍으면 그날 근무시간에 바로 들어갑니다. 비비큐와 피자마루가 같은 QR을 씁니다.</p><div class="staff-actions">'
      + (s.clock.token ? '<button type="button" class="button primary" data-qr-print>QR 인쇄</button><button type="button" class="button" data-qr-new>QR 새로 만들기</button>' : '<button type="button" class="button primary" data-qr-new>QR 만들기</button>') + '</div></div></section>'
      + '<section><h2>' + s.month + '월 기록</h2>' + (rest.length ? '<div class="service-list">' + rest.map((c) => row(c, c.state === 'kept' ? ' · 적어 둔 시간 유지' : '')).join('') + '</div>' : '<div class="empty">아직 찍은 기록이 없습니다.</div>') + '</section>'
      + (links.some((l) => l.status === 'linked') ? '<details class="staff-more"><summary>연결된 휴대폰 계정</summary>' + links.filter((l) => l.status === 'linked').map((l) => '<div class="service-row" data-link="' + l.user_id + '"><div><strong>' + esc(nameOf(l.staff_id)) + '</strong><p>' + esc(l.email) + '</p></div><button type="button" class="button" data-link-no>연결 해제</button></div>').join('') + '</details>' : '');
  }
  function drawQr() {
    const box = root.querySelector('[data-qr]'); if (!box || !s.clock?.token) return;
    const go = () => { if (box.isConnected && !box.firstChild) new window.QRCode(box, { text: CLOCK_URL + s.clock.token, width: 220, height: 220, correctLevel: window.QRCode.CorrectLevel?.M }); };
    if (window.QRCode) return go();
    const sc = document.createElement('script'); sc.src = '/my/vendor/qrcode.min.js'; sc.onload = go; sc.onerror = () => { box.textContent = 'QR을 그리지 못했습니다.'; }; document.head.append(sc);
  }
  function printSheet(html, node) {
    const sheet = root.querySelector('[data-slip-sheet]'); sheet.innerHTML = html; if (node) sheet.append(node);
    document.body.classList.add('staff-print-mode');
    const done = () => { document.body.classList.remove('staff-print-mode'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); window.print();
  }
  // ---- 전자근로계약서: 서명·링크·보관은 공통 전자문서 엔진 ----
  async function edoc(path, options = {}) {
    const token = await accessToken(); if (!token) throw new Error('다시 로그인해 주세요.');
    const res = await fetch(EDOC + path, { cache: 'no-store', ...options, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', 'x-ekodi-edoc-request': '1' } });
    const data = await res.json().catch(() => ({})); if (!res.ok) throw new Error(data.error || '전자문서 서비스에 연결하지 못했습니다. (' + res.status + ')'); return data;
  }
  const staffOfDoc = (d) => /staff:([0-9a-f-]{36})/.exec(d.source_note || '')?.[1] || '';
  async function loadDocs() {
    try {
      const list = (await edoc('')).documents.filter((d) => d.category === DOC_KIND && staffOfDoc(d) && d.status !== 'cancelled');
      s.docs = await Promise.all(list.map(async (d) => d.status === 'in_progress' ? { ...d, signers: (await edoc('/' + d.id)).signers } : d));
      s.docsError = '';
      // 서명이 끝난 계약은 직원 정보의 계약서 작성일·약정 시간에 채운다. 이미 적힌 값은 바꾸지 않는다.
      for (const d of s.docs.filter((x) => x.status === 'completed').reverse()) {
        const x = staffList().find((y) => y.id === staffOfDoc(d)); if (!x || x.contract_signed_on) continue;
        x.contract_signed_on = new Date(d.completed_at).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 10);
        if (x.weekly_hours == null) x.weekly_hours = /주 ([\d.]+)시간/.exec(d.summary || '')?.[1] ?? null;
        const { wages, shifts, months, updated_at, ...fields } = x; await rpc('store_staff_save', { p_slug: slug, p_staff: fields });
      }
    } catch (e) { s.docs = []; s.docsError = e.message; }
  }
  function contractView() {
    if (s.form) return contractForm();
    const label = { draft: '작성 중', in_progress: '서명 진행 중', completed: '서명 완료' };
    const docs = (s.docs || []).map((d) => '<article class="staff-pay" data-doc="' + d.id + '"><header><strong>' + esc(d.title) + '</strong><span class="tag ' + (d.status === 'completed' ? 'live' : '') + '">' + (label[d.status] || d.status) + '</span></header><p>' + esc(d.summary) + '</p>'
      + (d.signers || []).map((g) => '<div class="staff-signer"><span>' + esc(g.role_title + ' ' + g.signer_name) + ' · ' + (g.status === 'signed' ? '서명함' : g.status === 'active' ? '지금 서명할 차례' : '앞 사람 서명 후') + '</span>' + (g.link && !g.link_expired ? '<span class="staff-actions">' + (g.role_title === '사업주' ? '<a class="button' + (g.status === 'active' ? ' primary' : '') + '" target="_blank" rel="noopener" href="' + esc(g.link) + '">서명하러 가기</a>' : '<button type="button" class="button primary" data-share="' + esc(g.link) + '" data-name="' + esc(g.signer_name) + '">링크 보내기</button><button type="button" class="button" data-copy="' + esc(g.link) + '">링크 복사</button>') + '</span>' : g.link_expired ? '<button type="button" class="button" data-reissue="' + g.seq + '">링크 다시 만들기</button>' : '') + '</div>').join('')
      + '<div class="staff-actions">' + (d.status === 'draft' ? '<button type="button" class="button primary" data-doc-start>서명 요청 시작</button>' : '<button type="button" class="button" data-doc-print>계약서 보기 · 인쇄</button>') + (d.status !== 'completed' ? '<button type="button" class="button" data-doc-cancel>취소</button>' : '') + '</div></article>').join('');
    return (s.docsError ? '<div class="note">' + esc(s.docsError) + '</div>' : '') + '<div class="staff-chips">' + staffList().filter((x) => x.status === 'active').map((x) => '<button type="button" data-contract-new="' + x.id + '">' + esc(x.name) + ' 계약서 쓰기</button>').join('') + '</div>'
      + (docs || '<div class="empty"><strong>아직 전자근로계약서가 없습니다.</strong>직원을 골라 계약서를 쓰면 각자에게 보낼 서명 링크가 만들어집니다.</div>');
  }
  function newContract(x) {
    let last = {}; try { last = JSON.parse(localStorage.getItem('ekodi-staff-contract-pay') || '{}'); } catch { /* 저장소를 못 쓰면 기본값 */ }
    s.form = { staffId: x.id, employer_key: x.employer_key, pay_day: '10', pay_method: '근로자 명의 계좌로 입금', ...last,
      worker_name: x.name, duty: x.duty || '', start: x.started_on || today, end: '', place: 'BBQ 무안청계점 · 피자마루 목포대점 (전남광주통합특별시 무안군 청계면 승달산길 37-1)', wage: String(pay.wageOn(x, today) || ''), holiday: '일', days: contract.DAYS.map(() => ({})), insurance: [], minor: false };
  }
  function contractForm() {
    const c = s.form, f = (l, n, t = 'text', extra = '') => '<label class="site-field"><strong>' + l + '</strong><input name="' + n + '" type="' + t + '" value="' + esc(c[n] || '') + '" ' + extra + '></label>';
    return '<form data-contract-form><h2>' + esc(c.worker_name) + ' 근로계약서</h2><div class="site-grid">' + '<label class="site-field"><strong>고용하는 사업자</strong>' + employerSelect(c.employer_key) + '</label><div class="site-field"><strong>계약서에 들어갈 정보</strong><span data-employer-line>' + esc(employerLine(c.employer_key)) + '</span></div>'
      + f('직원 이름(서명할 사람)', 'worker_name') + f('직원 전화', 'worker_phone') + f('직원 주소', 'worker_address') + f('맡은 일', 'duty', 'text', 'placeholder="예: 홀 서빙, 주방 보조"') + f('근로 시작일', 'start', 'date') + f('종료일(없으면 비움)', 'end', 'date') + f('근무 장소', 'place') + f('시급(원)', 'wage', 'text', 'inputmode="numeric"')
      + f('임금 지급일(매월)', 'pay_day', 'text', 'inputmode="numeric" placeholder="예: 10"') + f('지급 방법', 'pay_method') + f('그 밖의 수당', 'allowance', 'text', 'placeholder="없으면 비움"')
      + '<label class="site-field"><strong>주휴일</strong><select name="holiday">' + contract.DAYS.map((d) => '<option' + (d === c.holiday ? ' selected' : '') + '>' + d + '</option>').join('') + '</select></label></div>'
      + '<h2>일하는 요일과 시각</h2><div class="staff-days">' + contract.DAYS.map((d, i) => '<div><b>' + d + '</b><input type="time" aria-label="' + d + ' 시작" name="s' + i + '" value="' + esc(c.days[i].start || '') + '"><span>~</span><input type="time" aria-label="' + d + ' 끝" name="e' + i + '" value="' + esc(c.days[i].end || '') + '"><label>휴게 <input inputmode="numeric" name="r' + i + '" value="' + esc(c.days[i].rest || '') + '" placeholder="0">분</label></div>').join('') + '</div>'
      + '<fieldset class="staff-checks"><legend>사회보험</legend>' + ['고용보험', '산재보험', '국민연금', '건강보험'].map((n) => '<label><input type="checkbox" name="insurance" value="' + n + '"' + (c.insurance.includes(n) ? ' checked' : '') + '>' + n + '</label>').join('') + '</fieldset>'
      + '<label class="staff-checks"><input type="checkbox" name="minor"' + (c.minor ? ' checked' : '') + '>18세 미만입니다(보호자 서명도 받음)</label><div class="site-grid" data-guardian' + (c.minor ? '' : ' hidden') + '>' + f('보호자 이름', 'guardian_name') + f('관계', 'guardian_relation', 'text', 'placeholder="예: 어머니"') + '</div>'
      + f('그 밖의 사항', 'extra') + '<div class="staff-actions"><button type="submit" class="button primary">내용 확인</button><button type="button" class="button" data-contract-close>닫기</button></div><div data-contract-preview></div></form>';
  }
  function readContract(form) {
    const v = Object.fromEntries(new FormData(form).entries()), c = s.form;
    c.employer_key = v.employer_key; const em = employerOf(c.employer_key); Object.assign(c, { employer_name: em.name, employer_rep: em.representative, employer_address: em.address, employer_phone: em.phone, employer_biz_no: em.biz_no || '' });
    for (const k of ['worker_name', 'worker_phone', 'worker_address', 'duty', 'start', 'end', 'place', 'pay_day', 'pay_method', 'allowance', 'holiday', 'guardian_name', 'guardian_relation', 'extra']) c[k] = String(v[k] || '').trim();
    c.wage = String(v.wage || '').replace(/[,\s원]/g, ''); c.minor = v.minor === 'on'; c.insurance = new FormData(form).getAll('insurance');
    c.days = contract.DAYS.map((_, i) => ({ start: v['s' + i] || '', end: v['e' + i] || '', rest: v['r' + i] || '0' }));
    return contract.build(c);
  }
  function minWageBanner() {
    const now = pay.MIN_WAGE[s.year], next = s.year === Number(today.slice(0, 4)) ? pay.MIN_WAGE[s.year + 1] : 0;
    return now ? '<p class="staff-minwage"><strong>' + s.year + '년 최저시급 ' + won(now) + '</strong>' + (next ? '<strong>' + (s.year + 1) + '년 1월 1일부터 ' + won(next) + '</strong>' : '') + '<small>고용노동부 고시 · 주휴수당 별도</small></p>' : '';
  }
  function draw() {
    const n = waiting(), tabs = [['hours', '근무시간'], ['clock', 'QR 출퇴근' + (n ? ' ' + n : '')], ['pay', '급여'], ['contract', '근로계약서'], ['staff', '직원'], ['year', '연간']];
    root.innerHTML = '<div class="staff-panel">' + minWageBanner() + '<div class="staff-head"><div class="staff-tabs" role="tablist">' + tabs.map(([k, l]) => '<button type="button" role="tab" data-tab="' + k + '" aria-selected="' + (k === s.tab) + '">' + l + '</button>').join('') + '</div>'
      + (['staff', 'contract'].includes(s.tab) ? '' : '<div class="staff-month"><button type="button" data-move="-1" aria-label="이전">‹</button><strong>' + s.year + '년' + (s.tab === 'year' ? '' : ' ' + s.month + '월') + '</strong><button type="button" data-move="1" aria-label="다음">›</button></div>') + '</div><p class="staff-notice" data-staff-notice role="status" hidden></p>'
      + ({ hours: hoursView, clock: clockView, pay: payView, contract: contractView, staff: staffView, year: yearView })[s.tab]() + '<section class="staff-slip" data-slip-sheet></section></div>';
    if (s.tab === 'clock') drawQr();
  }
  function hourInputs() { return [...root.querySelectorAll('[data-shift]')]; }
  function refreshTotal() { const sum = hourInputs().reduce((a, i) => a + (Number(i.value) || 0), 0); const el = root.querySelector('[data-hours-total]'); if (el) el.textContent = '합계 ' + hrs(Math.round(sum * 100) / 100) + (s.dirty ? ' · 저장 전' : ''); }
  const employerLine = (key) => { const e = employerOf(key); return [e.name, e.representative && '대표 ' + e.representative, e.biz_no && '사업자등록번호 ' + e.biz_no].filter(Boolean).join(' · '); };
  function csv() {
    const cell = (v) => { let t = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const lines = [['월', '소속 사업자', '이름', '근무시간', '조정시간', '시급', '기본급', '주휴수당', '조정금액', '세전합계', '공제', '지급할금액', '지급일', '지급한금액']];
    for (const x of visible()) { const m = pay.month(x, s.year, s.month); lines.push([m.key, employerOf(x.employer_key).name, x.name, m.hours, m.adjustHours, m.wage, m.basePay, m.holidayPay, m.adjustPay, m.gross, m.deduction, m.net, m.paidOn, m.paidAmount ?? '']); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = '급여_' + monthKey() + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function slip(x) {
    const m = pay.month(x, s.year, s.month), row = (a, b, c) => '<tr><td>' + a + '</td><td>' + b + '</td><td>' + c + '</td></tr>';
    printSheet('<h1>임금명세서</h1><p>' + esc(employerLine(x.employer_key)) + '</p><p>' + s.year + '년 ' + s.month + '월</p><p>성명 ' + esc(x.name) + ' · 지급일 ' + (m.paidOn ? esc(m.paidOn) : '____-__-__') + '</p><table><thead><tr><th>항목</th><th>계산 방법</th><th>금액</th></tr></thead><tbody>'
      + row('기본급', '근무 ' + hrs(m.hours) + ' × 시급(월말 기준 ' + won(m.wage) + ')', won(m.basePay)) + row('주휴수당', m.weeks.length + '주, ' + hrs(m.holidayHours) + ' × 시급', won(m.holidayPay))
      + (m.adjustPay ? row('조정', esc([m.adjustHours ? hrs(m.adjustHours) + ' × 시급' : '', m.adjustAmount ? '금액 ' + won(m.adjustAmount) : '', m.note].filter(Boolean).join(' · ')), won(m.adjustPay)) : '')
      + row('<b>지급 합계</b>', '', won(m.gross)) + row('공제', Number(x.deduction_rate) + '%', won(m.deduction)) + row('<b>실지급액</b>', '', won(m.paidOn ? m.paidAmount : m.net)) + '</tbody></table>');
  }
  function showParsed() {
    const box = root.querySelector('[data-paste-result]'), ok = s.parsed.filter((b) => b.year && b.entries.length && !b.bad), bad = s.parsed.filter((b) => !ok.includes(b));
    box.innerHTML = (ok.length ? '<ul>' + ok.map((b) => '<li>' + b.year + '년 ' + b.month + '월 · ' + hrs(b.hours) + (b.adjustHours ? ' + 조정 ' + hrs(b.adjustHours) : '') + '</li>').join('') + '</ul>' : '')
      + (bad.length ? '<p class="staff-flag">확인이 필요해 제외: ' + bad.map((b) => b.month + '월').join(', ') + ' (날짜와 요일이 맞지 않거나 시간 칸에 숫자가 아닌 값이 있음)</p>' : '')
      + (ok.length ? '<button type="button" class="button primary" data-paste-save>' + esc(current().name) + ' 근무로 ' + ok.length + '개월 저장</button>' : '<p class="staff-flag">읽을 수 있는 월별 표가 없습니다. 「4월」 같은 제목 줄부터 복사해 주세요.</p>');
  }
  root.onchange = (e) => { const line = e.target.name === 'employer_key' && root.querySelector('[data-employer-line]'); if (line) line.textContent = employerLine(e.target.value); if (e.target.name === 'minor') root.querySelector('[data-guardian]').hidden = !e.target.checked; };
  root.oninput = (e) => { if (e.target.matches('[data-shift]')) { s.dirty = true; refreshTotal(); } };
  root.onsubmit = (e) => {
    e.preventDefault(); const form = e.target, v = Object.fromEntries(new FormData(form).entries()), button = form.querySelector('button.button');
    const digits = (t) => String(t || '').replace(/[,\s원]/g, '');
    if (form.matches('[data-sales]')) { const sales = digits(v.sales); if (!/^\d{1,11}$/.test(sales)) return notice('매출은 숫자로 넣어 주세요.', true); return act(button, () => rpc('store_labor_sales_save', { p_slug: slug, p_month: monthKey(), p_sales: Number(sales) }), '매출을 저장했습니다.'); }
    if (form.matches('[data-employer]')) {
      if (v.biz_no.trim()) { const ok = bizNo(v.biz_no); if (!ok) return notice('사업자번호를 다시 확인해 주세요. 맞지 않는 번호입니다.', true); v.biz_no = ok; }
      return act(button, () => rpc('store_employer_save', { p_slug: slug, p_key: form.dataset.employer, p_values: v }), v.name + ' 사업자 정보를 저장했습니다.');
    }
    if (form.matches('[data-contract-form]')) {
      const out = readContract(form), box = form.querySelector('[data-contract-preview]');
      box.innerHTML = [...out.errors, ...out.warnings].map((t) => '<p class="staff-flag">' + esc(t) + '</p>').join('') + (out.text ? '<pre class="staff-contract">' + esc(out.text) + '</pre><button type="button" class="button primary" data-contract-send>이 내용으로 서명 링크 만들기</button>' : '');
      box.scrollIntoView({ block: 'nearest' }); return;
    }
    if (form.matches('[data-staff-form]')) {
      v.hourly_wage = digits(v.hourly_wage); if (v.hourly_wage && !/^\d{1,7}$/.test(v.hourly_wage)) return notice('시급은 숫자로 넣어 주세요.', true);
      if (v.hourly_wage && !v.wage_from) return notice(ERR.wage_from_required, true);
      if (s.editId) v.id = s.editId;
      return act(button, async () => { const id = await rpc('store_staff_save', { p_slug: slug, p_staff: v }); if (!s.editId) s.staffId = id; s.editId = ''; }, v.name + ' 님 정보를 저장했습니다.');
    }
  };
  root.onclick = (e) => {
    const b = e.target.closest('button'); if (!b || !root.contains(b)) return; const d = b.dataset;
    if (d.tab) { if (d.tab !== s.tab && leave()) { s.tab = d.tab; s.dirty = false; s.parsed = null; s.form = null; s.clockId = ''; if (d.tab === 'contract' || d.tab === 'clock') return act(b, async () => {}, ''); draw(); } return; }
    if ('qrPrint' in d) { const canvas = root.querySelector('[data-qr] canvas'); if (!canvas) return notice('QR이 아직 그려지지 않았습니다. 잠시 후 다시 눌러 주세요.', true); const big = document.createElement('canvas'); big.width = big.height = 660; const g = big.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(canvas, 0, 0, 660, 660); return printSheet('<h1>출퇴근 QR</h1><p>비비큐 무안청계점 · 피자마루 목포대점</p><p>출근할 때 한 번, 퇴근할 때 한 번 찍어 주세요.</p>', big); }
    if ('qrNew' in d) { if (!s.clock.token || confirm('새 QR을 만들면 지금 붙여 둔 QR은 쓸 수 없습니다. 새로 만들까요?')) act(b, () => rpc('store_clock_qr_rotate', { p_slug: slug }), 'QR을 만들었습니다. 인쇄해서 매장에 붙여 주세요.'); return; }
    if ('clockEdit' in d) { s.clockId = s.clockId === d.clockEdit ? '' : d.clockEdit; return draw(); }
    if (d.clockMode) {
      const box = b.closest('[data-clock]'), g = (n) => { const v = box.querySelector('[name="' + n + '"]').value; return v ? new Date(v + ':00+09:00').toISOString() : null; };
      if (d.clockMode === 'void' && !confirm('이 출퇴근 기록을 지울까요? 근무시간에 반영된 만큼도 빠집니다.')) return;
      return act(b, async () => { await rpc('store_clock_fix', { p_slug: slug, p_clock_id: box.dataset.clock, p_mode: d.clockMode, p_in: d.clockMode === 'apply' ? g('in') : null, p_out: d.clockMode === 'apply' ? g('out') : null }); s.clockId = ''; }, '출퇴근 기록을 처리했습니다.');
    }
    if ('linkOk' in d || 'linkNo' in d) {
      const box = b.closest('[data-link]'), staffId = 'linkOk' in d ? box.querySelector('select').value : null;
      if ('linkOk' in d && !staffId) return notice('연결할 직원을 골라 주세요.', true);
      return act(b, () => rpc('store_clock_link_set', { p_slug: slug, p_user_id: box.dataset.link, p_staff_id: staffId }), staffId ? '연결했습니다. 이제 직원이 QR을 찍으면 바로 기록됩니다.' : '연결을 풀었습니다.');
    }
    if (d.contractNew) { newContract(staffList().find((x) => x.id === d.contractNew)); return draw(); }
    if ('contractClose' in d) { s.form = null; return draw(); }
    if ('contractSend' in d) {
      const out = readContract(b.closest('form')); if (out.errors.length) return notice(out.errors[0], true);
      const c = s.form; try { localStorage.setItem('ekodi-staff-contract-pay', JSON.stringify({ pay_day: c.pay_day, pay_method: c.pay_method })); } catch { /* 편의 기능이라 실패해도 계속 */ }
      const worker = staffList().find((x) => x.id === c.staffId);
      return act(b, async () => { if (worker.employer_key !== c.employer_key) { const { wages, shifts, months, updated_at, ...fields } = worker; await rpc('store_staff_save', { p_slug: slug, p_staff: { ...fields, employer_key: c.employer_key } }); } const made = await edoc('', { method: 'POST', body: JSON.stringify({ title: out.title, category: DOC_KIND, summary: out.summary, content_kind: 'text', body_text: out.text, signers: out.signers, source_note: '직원 · 급여에서 작성 (staff:' + c.staffId + ')' }) }); s.form = null; await edoc('/' + made.id + '/start', { method: 'POST' }); }, '서명 링크를 만들었습니다. 근로자부터 차례로 서명합니다.');
    }
    if (d.copy || d.share) {
      const link = d.copy || d.share, text = (d.name ? d.name + '님, ' : '') + '근로계약서입니다. 내용을 확인하고 서명해 주세요. 서명한 뒤에도 이 링크에서 계약서를 볼 수 있습니다.\n' + link;
      const copy = () => navigator.clipboard.writeText(d.copy ? link : text).then(() => notice('복사했습니다. 본인에게만 보내 주세요.')).catch(() => { window.prompt('아래 내용을 복사해 주세요.', text); });
      if (d.share && navigator.share) navigator.share({ text }).catch((e) => { if (e.name !== 'AbortError') copy(); }); else copy();
      return;
    }
    const docCard = b.closest('[data-doc]');
    if (docCard) {
      const id = docCard.dataset.doc;
      if ('docStart' in d) return act(b, () => edoc('/' + id + '/start', { method: 'POST' }), '서명 링크를 만들었습니다.');
      if (d.reissue) return act(b, () => edoc('/' + id + '/signers/' + d.reissue + '/reissue', { method: 'POST' }), '새 링크를 만들었습니다. 전에 보낸 링크는 쓸 수 없습니다.');
      if ('docCancel' in d) { const reason = window.prompt('취소하는 이유를 적어 주세요. 보낸 서명 링크는 쓸 수 없게 됩니다.'); if (reason?.trim()) act(b, () => edoc('/' + id + '/cancel', { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) }), '계약서를 취소했습니다.'); return; }
      if ('docPrint' in d) return edoc('/' + id).then((r) => {
        const box = document.createElement('div'); box.className = 'staff-signs';
        for (const g of r.signers) {
          const cell = document.createElement('div'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); cell.append(g.role_title + ' ' + g.signer_name + (g.signed_at ? ' · ' + clockTime(g.signed_at) : ' · 서명 전')); svg.setAttribute('viewBox', '0 0 1000 400');
          for (const st of g.signature || []) { const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', 'M' + st.map((q) => q.join(' ')).join(' L')); path.setAttribute('fill', 'none'); path.setAttribute('stroke', '#111'); path.setAttribute('stroke-width', '9'); svg.append(path); }
          cell.append(svg); box.append(cell);
        }
        printSheet('<pre class="staff-contract">' + esc(r.document.body_text) + '</pre><p class="staff-foot">' + esc(r.document.doc_no + ' · 문서 지문 ' + r.document.content_sha256) + '</p>', box);
      }).catch((e) => notice(e.message, true));
    }
    if (d.move) { if (!leave()) return; s.dirty = false; s.parsed = null; const before = s.year; if (s.tab === 'year') s.year += Number(d.move); else { s.month += Number(d.move); if (s.month < 1) { s.month = 12; s.year--; } if (s.month > 12) { s.month = 1; s.year++; } } if (s.year !== before || s.tab === 'clock') return act(null, async () => {}, ''); return draw(); }
    if (d.pick) { if (leave()) { s.staffId = d.pick; s.dirty = false; s.parsed = null; draw(); } return; }
    if (d.edit) { s.editId = d.edit; draw(); root.querySelector('[data-staff-form]').scrollIntoView({ block: 'start' }); return; }
    if ('new' in d) { s.editId = ''; return draw(); }
    if ('fillGo' in d) { for (const input of hourInputs()) { const w = root.querySelector('[data-fill="' + pay.weekday(input.dataset.shift) + '"]').value.trim(); if (!input.value.trim() && w) { input.value = w; s.dirty = true; } } return refreshTotal(); }
    if ('saveHours' in d) {
      const staff = current(), entries = [];
      for (const input of hourInputs()) { const t = input.value.trim(), n = t === '' ? 0 : Number(t); if (!Number.isFinite(n) || n < 0 || n > 24) { input.focus(); return notice(Number(input.dataset.shift.slice(8)) + '일 시간을 확인해 주세요. 0부터 24까지 넣을 수 있습니다.', true); } if (n !== Number(staff.shifts[input.dataset.shift] || 0)) entries.push({ date: input.dataset.shift, hours: n }); }
      if (!entries.length) return notice('바뀐 내용이 없습니다.');
      return act(b, () => rpc('store_staff_shifts_save', { p_slug: slug, p_staff_id: staff.id, p_entries: entries }), staff.name + ' 님 근무시간을 저장했습니다.');
    }
    if ('pasteCheck' in d) { s.parsed = pay.parseSheet(root.querySelector('[data-paste]').value); return showParsed(); }
    if ('pasteSave' in d) {
      const staff = current(), ok = s.parsed.filter((x) => x.year && x.entries.length && !x.bad);
      return act(b, async () => {
        await rpc('store_staff_shifts_save', { p_slug: slug, p_staff_id: staff.id, p_entries: ok.flatMap((x) => x.entries) });
        for (const x of ok) if (x.adjustHours) await rpc('store_staff_month_save', { p_slug: slug, p_staff_id: staff.id, p_month: x.year + '-' + pay.pad(x.month), p_values: { adjust_hours: x.adjustHours, note: '시트에서 옮긴 추가 시간' } });
        s.parsed = null; s.year = ok[ok.length - 1].year; s.month = ok[ok.length - 1].month;
      }, staff.name + ' 님 근무 ' + ok.length + '개월을 옮겼습니다.');
    }
    if ('csv' in d) return csv();
    const card = b.closest('[data-staff]'); if (!card) return; const x = staffList().find((y) => y.id === card.dataset.staff), m = pay.month(x, s.year, s.month);
    const save = (values, text) => act(b, () => rpc('store_staff_month_save', { p_slug: slug, p_staff_id: x.id, p_month: m.key, p_values: values }), text);
    if ('slip' in d) return slip(x);
    const kept = { adjust_hours: m.adjustHours, adjust_amount: m.adjustAmount, note: m.note };
    if ('adjust' in d) { const g = (n) => card.querySelector('[name="' + n + '"]').value.trim(), h = Number(g('adjust_hours') || 0), a = Number(g('adjust_amount').replace(/,/g, '') || 0); if (!Number.isFinite(h) || !Number.isInteger(a)) return notice('조정 값은 숫자로 넣어 주세요.', true); return save({ adjust_hours: h, adjust_amount: a, note: g('note') }, x.name + ' 님 조정을 저장했습니다.'); }
    if ('pay' in d) { if (confirm(x.name + ' 님 ' + s.month + '월 급여 ' + won(m.net) + '을 지급완료로 표시할까요? 실제 이체는 되지 않습니다.')) save({ ...kept, paid_on: today, paid_amount: m.net }, x.name + ' 님 급여를 지급완료로 표시했습니다.'); return; }
    if ('unpay' in d) { if (confirm(x.name + ' 님 ' + s.month + '월 지급 표시를 풀까요?')) save(kept, '지급 표시를 풀었습니다.'); }
  };
  return load();
}

export const STORE_STAFF_CSS = `
.staff-panel{display:grid;gap:12px;font-size:14px}.staff-panel [hidden]{display:none!important}
.staff-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.staff-tabs,.staff-chips{display:flex;gap:6px;flex-wrap:wrap}
.staff-tabs button,.staff-chips button,.staff-month button{min-height:40px;padding:7px 13px;border:1px solid #d8e3d9;border-radius:9px;background:#fff;color:#43594a;font:inherit;font-size:13px;font-weight:750;cursor:pointer}
.staff-tabs button[aria-selected="true"],.staff-chips button[aria-pressed="true"]{background:#205b38;border-color:#205b38;color:#fff}.staff-month{display:flex;align-items:center;gap:10px}.staff-month strong{min-width:92px;text-align:center;font-size:16px}
.staff-notice{margin:0;padding:10px 12px;border-radius:9px;background:#eef7f0;color:#17492b;font-weight:700}.staff-notice[data-bad="1"]{background:#fbeeee;color:#96351f}
.staff-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.staff-dow{text-align:center;font-size:12px;color:#66736a}.staff-day{display:grid;gap:2px;padding:4px;border:1px solid #e1e8e2;border-radius:8px;background:#fff}.staff-day[data-today="1"]{border-color:#205b38;border-width:2px;padding:3px}.staff-day span{font-size:11px;color:#66736a}
.staff-day input{width:100%;min-width:0;min-height:36px;padding:0;border:0;background:#f5f8f5;border-radius:6px;text-align:center;font:inherit;font-size:16px;font-weight:750;color:#172018}.staff-day input:disabled{background:#eceeec;color:#59645d}.staff-panel input:focus-visible,.staff-panel button:focus-visible{outline:3px solid #bd9e56;outline-offset:1px}
.staff-bar,.staff-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.staff-actions{justify-content:flex-start;margin-top:10px}.staff-panel .button{min-height:42px;font-size:13px}.staff-panel .site-field{min-width:0}.staff-panel .site-field input,.staff-panel .site-field select{min-width:0;max-width:100%}.staff-slip td,.staff-slip th{white-space:normal}.staff-slip td:last-child{white-space:nowrap}.staff-slip .staff-foot{overflow-wrap:anywhere}
.staff-more{padding:10px 12px;border:1px solid #e1e8e2;border-radius:10px}.staff-more summary{cursor:pointer;font-weight:750}.staff-more p{line-height:1.6}.staff-more textarea{width:100%;font:inherit;font-size:16px;border:1px solid #cddcd0;border-radius:8px;margin-bottom:8px}.staff-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin:10px 0}.staff-week label{text-align:center;font-size:12px}
.staff-week input,.staff-adjust input,.staff-sales input{width:100%;min-height:40px;padding:4px 8px;border:1px solid #cddcd0;border-radius:8px;font:inherit;font-size:16px}.staff-week input{padding:0;text-align:center}
.staff-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.staff-kpi div{padding:12px;border-radius:10px;background:#eef5f0}.staff-kpi small{display:block;color:#56645b;font-size:12px}.staff-kpi strong{display:block;margin-top:3px;font-size:18px}
.staff-sales{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap}.staff-sales label{display:grid;gap:3px;font-size:12px}.staff-pay{padding:14px;border:1px solid #dce5dc;border-radius:12px;background:#fff}.staff-pay header{display:flex;justify-content:space-between;align-items:center;font-size:16px}
.staff-pay dl{margin:10px 0;display:grid;gap:6px}.staff-pay dl div{display:flex;justify-content:space-between;gap:10px}.staff-pay dt{color:#56645b}.staff-pay dd{margin:0;font-weight:750;white-space:nowrap}.staff-pay .staff-net{padding-top:7px;border-top:1px solid #e1e8e2;font-size:16px}.staff-net dt{color:#172018;font-weight:800}
.staff-flag{margin:4px 0;color:#8a4a12;font-weight:700}.staff-adjust{display:grid;grid-template-columns:1fr 1fr 2fr auto;gap:8px;align-items:end}.staff-adjust label{display:grid;gap:3px;font-size:12px}.staff-foot{margin:0;color:#66736a;font-size:12px;line-height:1.6}.staff-panel form h2{margin:8px 0 10px}.staff-panel .site-field input,.staff-panel .site-field select{font-size:16px;min-height:42px}.staff-panel table{font-size:13px}.staff-slip{display:none}
.staff-minwage{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;margin:0;padding:11px 14px;border-radius:10px;background:#fff4dc;color:#5f3d05;font-size:15px}.staff-minwage small{font-size:12px;color:#7a5a20}
.staff-split{display:flex;flex-wrap:wrap;gap:4px 18px;margin:0}.staff-pay header small{font-size:12px;font-weight:650;color:#56645b}.staff-panel section h2{margin:4px 0 8px}.staff-clock-edit{display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px;margin:6px 0 10px;padding:12px;border:1px solid #ead8b3;border-radius:10px;background:#fffaf0}.staff-clock-edit p{flex:1 1 100%;margin:0}.staff-clock-edit label{display:grid;gap:3px;font-size:12px}.staff-clock-edit input,.staff-clock-edit select{min-height:42px;padding:4px 8px;border:1px solid #cddcd0;border-radius:8px;background:#fff;font:inherit;font-size:16px}
.staff-qr{display:flex;flex-wrap:wrap;gap:16px;align-items:center;padding:14px;border:1px solid #dce5dc;border-radius:12px}.staff-qr>div:last-child{flex:1 1 220px}.staff-qr p{margin:0;line-height:1.6}.staff-qr canvas,.staff-qr img{display:block;max-width:220px}
.staff-signer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:9px 0;border-top:1px solid #e8eee8}.staff-signer .staff-actions{margin:0}.staff-panel a.button{display:inline-flex;align-items:center}
.staff-days{display:grid;gap:6px}.staff-days>div{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.staff-days b{width:18px}.staff-days input{min-height:42px;padding:4px 6px;border:1px solid #cddcd0;border-radius:8px;font:inherit;font-size:16px;min-width:0}.staff-days label input{width:52px}.staff-days label{font-size:13px}
.staff-checks{display:flex;flex-wrap:wrap;gap:8px 16px;margin:12px 0;padding:10px 12px;border:1px solid #e1e8e2;border-radius:10px}.staff-checks label{display:inline-flex;align-items:center;gap:6px;min-height:32px}.staff-checks input{width:18px;height:18px}
.staff-contract{margin:10px 0;padding:14px;border:1px solid #dce5dc;border-radius:10px;background:#fff;font:inherit;font-size:14px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere}.staff-signs{display:flex;gap:14px}.staff-signs>div{flex:1;font-size:12px}.staff-signs svg{display:block;width:100%;max-width:200px}
@media(max-width:620px){.staff-panel .site-grid{grid-template-columns:1fr}.staff-adjust{grid-template-columns:1fr 1fr}.staff-adjust label:nth-child(3){grid-column:1/-1}.staff-cal{gap:3px}.staff-day{padding:2px}.staff-kpi strong{font-size:15px}.staff-kpi div{padding:9px}}
@media print{body.staff-print-mode *{visibility:hidden!important}body.staff-print-mode .staff-slip,body.staff-print-mode .staff-slip *{visibility:visible!important}body.staff-print-mode .staff-slip{display:block;position:absolute;left:0;top:0;width:100%;font-size:14px;color:#000}body.staff-print-mode .staff-slip table{font-size:14px}body.staff-print-mode .staff-panel>*:not(.staff-slip){display:none!important}}
`;
