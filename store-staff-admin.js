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
  const { root, rpc, esc, setState, slug, storeName, pay } = ctx;
  const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  const won = (n) => new Intl.NumberFormat('ko-KR').format(Math.round(Number(n || 0))) + '원';
  const hrs = (n) => new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 }).format(Number(n || 0)) + '시간';
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const s = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)), tab: 'hours', staffId: '', editId: '', data: null, dirty: false, parsed: null };
  const ERR = { month_already_paid: '지급완료로 표시한 달입니다. 급여 탭에서 지급 표시를 먼저 풀어 주세요.', store_owner_or_admin_required: '이 매장 관리자만 볼 수 있습니다.',
    resident_number_not_allowed: '주민등록번호는 저장하지 않습니다. 메모에서 지워 주세요.', wage_from_required: '시급 적용 시작일을 넣어 주세요.', name_required: '이름을 넣어 주세요.' };
  const message = (e) => ERR[e.message] || ('저장하거나 불러오지 못했습니다. ' + (e.message || ''));
  const staffList = () => s.data?.staff || [];
  const current = () => staffList().find((x) => x.id === s.staffId) || null;
  const visible = () => staffList().filter((x) => { const m = pay.month(x, s.year, s.month); return x.status === 'active' || m.totalHours || m.paidOn; });
  const monthKey = () => s.year + '-' + pay.pad(s.month);
  const notice = (text, bad) => { const el = root.querySelector('[data-staff-notice]'); if (el) { el.textContent = text; el.dataset.bad = bad ? '1' : ''; el.hidden = !text; } };
  async function load(text) {
    setState('직원 근무 확인 중');
    s.data = await rpc('store_staff_year_snapshot', { p_slug: slug, p_year: s.year });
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
      return '<article class="staff-pay" data-staff="' + x.id + '"><header><strong>' + esc(x.name) + '</strong><span class="tag ' + (m.paidOn ? 'live' : '') + '">' + (m.paidOn ? esc(m.paidOn) + ' 지급' : '미지급') + '</span></header>'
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
      + '<form class="staff-sales" data-sales><label>이달 매출<input inputmode="numeric" name="sales" value="' + (sales || '') + '" placeholder="원"></label><button class="button">매출 저장</button><button type="button" class="button" data-csv>엑셀용 내려받기</button></form>'
      + (cards || '<div class="empty"><strong>이달 근무 기록이 없습니다.</strong></div>')
      + '<p class="staff-foot">세전 예상 금액입니다. 야간·연장 가산수당과 4대보험료는 자동 계산하지 않으니 금액 조정에 넣어 주세요. 주휴수당은 주 15시간 이상이고 약속한 날 모두 출근한 주에 생깁니다.</p>';
  }
  function staffView() {
    const e = staffList().find((x) => x.id === s.editId) || null, v = (k) => esc(e?.[k] ?? ''), nowWage = e ? pay.wageOn(e, today) : 0;
    const soon = pay.addDays(today, 30);
    const list = staffList().map((x) => { const wage = pay.wageOn(x, today), warn = x.status !== 'active' ? [] : [!x.contract_signed_on ? '근로계약서 확인' : '', !x.health_cert_expires_on ? '보건증 날짜 없음' : x.health_cert_expires_on < today ? '보건증 만료' : x.health_cert_expires_on <= soon ? '보건증 만료 임박' : ''].filter(Boolean);
      return '<div class="service-row"><div><strong>' + esc(x.name) + (x.status === 'left' ? ' · 퇴사' : '') + '</strong><p>' + esc([x.duty, wage ? '시급 ' + won(wage) : '시급 미등록', ...warn].filter(Boolean).join(' · ')) + '</p></div><button type="button" class="button" data-edit="' + x.id + '">수정</button></div>'; }).join('');
    const f = (label, name, type, extra = '') => '<label class="site-field"><strong>' + label + '</strong><input name="' + name + '" type="' + type + '" value="' + v(name) + '" ' + extra + '></label>';
    return '<div class="service-list">' + list + '</div><form data-staff-form><h2>' + (e ? esc(e.name) + ' 수정' : '직원 추가') + '</h2><div class="site-grid">'
      + f('이름', 'name', 'text', 'required maxlength="40"') + f('맡은 일', 'duty', 'text', 'maxlength="40" placeholder="예: 홀, 주방, 배달"')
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
  function draw() {
    const tabs = [['hours', '근무시간'], ['pay', '급여'], ['staff', '직원'], ['year', '연간']];
    root.innerHTML = '<div class="staff-panel"><div class="staff-head"><div class="staff-tabs" role="tablist">' + tabs.map(([k, l]) => '<button type="button" role="tab" data-tab="' + k + '" aria-selected="' + (k === s.tab) + '">' + l + '</button>').join('') + '</div>'
      + (s.tab === 'staff' ? '' : '<div class="staff-month"><button type="button" data-move="-1" aria-label="이전">‹</button><strong>' + s.year + '년' + (s.tab === 'year' ? '' : ' ' + s.month + '월') + '</strong><button type="button" data-move="1" aria-label="다음">›</button></div>') + '</div><p class="staff-notice" data-staff-notice role="status" hidden></p>'
      + ({ hours: hoursView, pay: payView, staff: staffView, year: yearView })[s.tab]() + '<section class="staff-slip" data-slip-sheet></section></div>';
  }
  function hourInputs() { return [...root.querySelectorAll('[data-shift]')]; }
  function refreshTotal() { const sum = hourInputs().reduce((a, i) => a + (Number(i.value) || 0), 0); const el = root.querySelector('[data-hours-total]'); if (el) el.textContent = '합계 ' + hrs(Math.round(sum * 100) / 100) + (s.dirty ? ' · 저장 전' : ''); }
  function csv() {
    const cell = (v) => { let t = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const lines = [['월', '이름', '근무시간', '조정시간', '시급', '기본급', '주휴수당', '조정금액', '세전합계', '공제', '지급할금액', '지급일', '지급한금액']];
    for (const x of visible()) { const m = pay.month(x, s.year, s.month); lines.push([m.key, x.name, m.hours, m.adjustHours, m.wage, m.basePay, m.holidayPay, m.adjustPay, m.gross, m.deduction, m.net, m.paidOn, m.paidAmount ?? '']); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = '급여_' + monthKey() + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function slip(x) {
    const m = pay.month(x, s.year, s.month), row = (a, b, c) => '<tr><td>' + a + '</td><td>' + b + '</td><td>' + c + '</td></tr>';
    root.querySelector('[data-slip-sheet]').innerHTML = '<h1>임금명세서</h1><p>' + esc(storeName) + ' · ' + s.year + '년 ' + s.month + '월</p><p>성명 ' + esc(x.name) + ' · 지급일 ' + (m.paidOn ? esc(m.paidOn) : '____-__-__') + '</p><table><thead><tr><th>항목</th><th>계산 방법</th><th>금액</th></tr></thead><tbody>'
      + row('기본급', '근무 ' + hrs(m.hours) + ' × 시급(월말 기준 ' + won(m.wage) + ')', won(m.basePay)) + row('주휴수당', m.weeks.length + '주, ' + hrs(m.holidayHours) + ' × 시급', won(m.holidayPay))
      + (m.adjustPay ? row('조정', esc([m.adjustHours ? hrs(m.adjustHours) + ' × 시급' : '', m.adjustAmount ? '금액 ' + won(m.adjustAmount) : '', m.note].filter(Boolean).join(' · ')), won(m.adjustPay)) : '')
      + row('<b>지급 합계</b>', '', won(m.gross)) + row('공제', Number(x.deduction_rate) + '%', won(m.deduction)) + row('<b>실지급액</b>', '', won(m.paidOn ? m.paidAmount : m.net)) + '</tbody></table>';
    document.body.classList.add('staff-print-mode');
    const done = () => { document.body.classList.remove('staff-print-mode'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); window.print();
  }
  function showParsed() {
    const box = root.querySelector('[data-paste-result]'), ok = s.parsed.filter((b) => b.year && b.entries.length && !b.bad), bad = s.parsed.filter((b) => !ok.includes(b));
    box.innerHTML = (ok.length ? '<ul>' + ok.map((b) => '<li>' + b.year + '년 ' + b.month + '월 · ' + hrs(b.hours) + (b.adjustHours ? ' + 조정 ' + hrs(b.adjustHours) : '') + '</li>').join('') + '</ul>' : '')
      + (bad.length ? '<p class="staff-flag">확인이 필요해 제외: ' + bad.map((b) => b.month + '월').join(', ') + ' (날짜와 요일이 맞지 않거나 시간 칸에 숫자가 아닌 값이 있음)</p>' : '')
      + (ok.length ? '<button type="button" class="button primary" data-paste-save>' + esc(current().name) + ' 근무로 ' + ok.length + '개월 저장</button>' : '<p class="staff-flag">읽을 수 있는 월별 표가 없습니다. 「4월」 같은 제목 줄부터 복사해 주세요.</p>');
  }
  root.oninput = (e) => { if (e.target.matches('[data-shift]')) { s.dirty = true; refreshTotal(); } };
  root.onsubmit = (e) => {
    e.preventDefault(); const form = e.target, v = Object.fromEntries(new FormData(form).entries()), button = form.querySelector('button.button');
    const digits = (t) => String(t || '').replace(/[,\s원]/g, '');
    if (form.matches('[data-sales]')) { const sales = digits(v.sales); if (!/^\d{1,11}$/.test(sales)) return notice('매출은 숫자로 넣어 주세요.', true); return act(button, () => rpc('store_labor_sales_save', { p_slug: slug, p_month: monthKey(), p_sales: Number(sales) }), '매출을 저장했습니다.'); }
    if (form.matches('[data-staff-form]')) {
      v.hourly_wage = digits(v.hourly_wage); if (v.hourly_wage && !/^\d{1,7}$/.test(v.hourly_wage)) return notice('시급은 숫자로 넣어 주세요.', true);
      if (v.hourly_wage && !v.wage_from) return notice(ERR.wage_from_required, true);
      if (s.editId) v.id = s.editId;
      return act(button, async () => { const id = await rpc('store_staff_save', { p_slug: slug, p_staff: v }); if (!s.editId) s.staffId = id; s.editId = ''; }, v.name + ' 님 정보를 저장했습니다.');
    }
  };
  root.onclick = (e) => {
    const b = e.target.closest('button'); if (!b || !root.contains(b)) return; const d = b.dataset;
    if (d.tab) { if (d.tab !== s.tab && leave()) { s.tab = d.tab; s.dirty = false; s.parsed = null; draw(); } return; }
    if (d.move) { if (!leave()) return; s.dirty = false; s.parsed = null; const before = s.year; if (s.tab === 'year') s.year += Number(d.move); else { s.month += Number(d.move); if (s.month < 1) { s.month = 12; s.year--; } if (s.month > 12) { s.month = 1; s.year++; } } if (s.year !== before) return act(null, async () => {}, ''); return draw(); }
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
.staff-bar,.staff-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.staff-actions{justify-content:flex-start;margin-top:10px}.staff-panel .button{min-height:42px;font-size:13px}.staff-panel .site-field{min-width:0}.staff-panel .site-field input,.staff-panel .site-field select{min-width:0;max-width:100%}.staff-slip td,.staff-slip th{white-space:normal}.staff-slip td:last-child{white-space:nowrap}
.staff-more{padding:10px 12px;border:1px solid #e1e8e2;border-radius:10px}.staff-more summary{cursor:pointer;font-weight:750}.staff-more p{line-height:1.6}.staff-more textarea{width:100%;font:inherit;font-size:16px;border:1px solid #cddcd0;border-radius:8px;margin-bottom:8px}.staff-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin:10px 0}.staff-week label{text-align:center;font-size:12px}
.staff-week input,.staff-adjust input,.staff-sales input{width:100%;min-height:40px;padding:4px 8px;border:1px solid #cddcd0;border-radius:8px;font:inherit;font-size:16px}.staff-week input{padding:0;text-align:center}
.staff-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.staff-kpi div{padding:12px;border-radius:10px;background:#eef5f0}.staff-kpi small{display:block;color:#56645b;font-size:12px}.staff-kpi strong{display:block;margin-top:3px;font-size:18px}
.staff-sales{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap}.staff-sales label{display:grid;gap:3px;font-size:12px}.staff-pay{padding:14px;border:1px solid #dce5dc;border-radius:12px;background:#fff}.staff-pay header{display:flex;justify-content:space-between;align-items:center;font-size:16px}
.staff-pay dl{margin:10px 0;display:grid;gap:6px}.staff-pay dl div{display:flex;justify-content:space-between;gap:10px}.staff-pay dt{color:#56645b}.staff-pay dd{margin:0;font-weight:750;white-space:nowrap}.staff-pay .staff-net{padding-top:7px;border-top:1px solid #e1e8e2;font-size:16px}.staff-net dt{color:#172018;font-weight:800}
.staff-flag{margin:4px 0;color:#8a4a12;font-weight:700}.staff-adjust{display:grid;grid-template-columns:1fr 1fr 2fr auto;gap:8px;align-items:end}.staff-adjust label{display:grid;gap:3px;font-size:12px}.staff-foot{margin:0;color:#66736a;font-size:12px;line-height:1.6}.staff-panel form h2{margin:8px 0 10px}.staff-panel .site-field input,.staff-panel .site-field select{font-size:16px;min-height:42px}.staff-panel table{font-size:13px}.staff-slip{display:none}
@media(max-width:620px){.staff-panel .site-grid{grid-template-columns:1fr}.staff-adjust{grid-template-columns:1fr 1fr}.staff-adjust label:nth-child(3){grid-column:1/-1}.staff-cal{gap:3px}.staff-day{padding:2px}.staff-kpi strong{font-size:15px}.staff-kpi div{padding:9px}}
@media print{body.staff-print-mode *{visibility:hidden!important}body.staff-print-mode .staff-slip,body.staff-print-mode .staff-slip *{visibility:visible!important}body.staff-print-mode .staff-slip{display:block;position:absolute;left:0;top:0;width:100%;font-size:14px;color:#000}body.staff-print-mode .staff-slip table{font-size:14px}body.staff-print-mode .staff-panel>*:not(.staff-slip){display:none!important}}
`;
