// 청계면상인회 수입·지출 화면 — 총무용(관리)과 회원용(열람)이 같은 모듈을 쓴다.
// 권한은 서버가 최종 판단한다(회원 토큰으로는 수정 API가 403). 원본은 에코디 DB.
const API = '/storage/api/control/storage/google/cheonggye-accounting';
const STYLE = '/cgma/admin/assets/cgma-accounting.css?v=20261202b';
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
const won = value => `${Number(value || 0).toLocaleString('ko-KR')}원`;
const num = value => Number(value || 0).toLocaleString('ko-KR');
const digits = value => String(value ?? '').replace(/[^\d]/g, '');
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const UNCLASSIFIED = '미분류';
const ACTION_LABEL = { 'entry-create':'거래 입력', 'entry-update':'거래 수정', 'entry-delete':'거래 삭제', 'budget-create':'예산항목 추가', 'budget-update':'예산 수정', 'budget-delete':'예산항목 삭제', 'account-create':'통장 추가', 'account-update':'통장 수정', 'account-delete':'통장 삭제', 'year-create':'새 연도 시작', 'sheet-import':'시트 자료 가져오기' };

function installStyle() {
  if (document.querySelector('link[data-cgma-accounting-style]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = STYLE; link.dataset.cgmaAccountingStyle = 'true';
  document.head.append(link);
}

export async function mountCgmaAccounting({ root, getToken, state = () => {}, summaryRoot = null }) {
  if (!root || typeof getToken !== 'function') throw new Error('CGMA_ACCOUNTING_CONTEXT_REQUIRED');
  installStyle();
  let data = null, year = '', tab = 'budget', filter = { kind:'', category:'', q:'' }, editing = null, editingAccount = null, busy = false;
  const $ = selector => root.querySelector(selector);
  const isManager = () => data?.role === 'manager';

  async function request(path = '', options = {}) {
    const token = await getToken();
    if (!token) throw Object.assign(new Error('로그인이 필요합니다.'), { status:401 });
    const headers = new Headers(options.headers || {});
    headers.set('authorization', `Bearer ${token}`);
    if (options.body) headers.set('content-type', 'application/json');
    const query = year ? `?year=${encodeURIComponent(year)}` : '';
    const response = await fetch(API + path + query, { cache:'no-store', ...options, headers });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(body.error || `회계 API 오류 (${response.status})`), { status:response.status, code:body.code || '' });
    return body;
  }
  const message = (text, error = false) => { const el = $('#cgmaAccMessage'); if (el) { el.textContent = text || ''; el.dataset.error = error ? 'true' : 'false'; } };
  async function act(label, work, done) {
    if (busy) return; busy = true; state(`${label} 중`);
    try { await work(); await refresh(true); if (done) message(done); state('저장됨'); }
    catch (error) { message(error.message, true); state(`${label} 실패`); if (error.code === 'CGMA_ACCOUNTING_CONFLICT') await refresh(true); }
    finally { busy = false; }
  }
  const categoriesFor = kind => [...new Set((data?.budgetItems || []).filter(item => item.direction === (kind === '수입' ? 'in' : 'out')).map(item => item.name))];

  function renderShell() {
    root.innerHTML = `<section class="cgma-acc" aria-live="polite">
      <div class="cgma-acc-head">
        <div><h2>수입·지출 관리 <small id="cgmaAccRole"></small></h2><p class="cgma-acc-sub">청계면상인회 예산 대비 집행과 세부내역</p></div>
        <div class="cgma-acc-actions">
          <label>연도 <select id="cgmaAccYear" aria-label="연도"></select></label>
          <button type="button" id="cgmaAccRefresh">새로고침</button>
          <button type="button" id="cgmaAccNewYear" hidden>새 연도 시작</button>
          <button type="button" id="cgmaAccPrint">인쇄</button>
        </div>
      </div>
      <p id="cgmaAccMessage" class="cgma-acc-message" role="status"></p>
      <div id="cgmaAccEmpty" class="cgma-acc-empty" hidden></div>
      <div class="cgma-acc-cards" id="cgmaAccCards"></div>
      <ul class="cgma-acc-checks" id="cgmaAccChecks" hidden></ul>
      <details class="cgma-acc-form-wrap" id="cgmaAccFormWrap" hidden>
        <summary id="cgmaAccFormTitle">+ 수입·지출 입력</summary>
        <form id="cgmaAccForm" class="cgma-acc-form">
          <label>일자<input type="date" name="date" required></label>
          <fieldset><legend>구분</legend><label><input type="radio" name="kind" value="수입">수입</label><label><input type="radio" name="kind" value="지출" checked>지출</label></fieldset>
          <label>항목<select name="category"></select></label>
          <label class="wide">내역<input name="description" maxlength="300" placeholder="예: 임원 회의 식대 (3회)" required></label>
          <label>금액(원)<input name="amount" inputmode="numeric" placeholder="50000" required></label>
          <div class="cgma-acc-form-buttons"><button type="submit" class="primary">저장</button><button type="button" id="cgmaAccCancel" hidden>수정 취소</button></div>
        </form>
      </details>
      <nav class="cgma-acc-tabs" role="tablist">
        <button type="button" role="tab" data-tab="budget">예산 대비 집행</button>
        <button type="button" role="tab" data-tab="ledger">세부내역</button>
        <button type="button" role="tab" data-tab="accounts">통장현황</button>
        <button type="button" role="tab" data-tab="audit" hidden>변경이력</button>
      </nav>
      <div id="cgmaAccPanel"></div>
    </section>`;
  }

  function renderCards() {
    const s = data.summary;
    const unclassified = s.unclassified.length;
    const cards = [
      ['총수입', won(s.income.actual), `예산 ${won(s.income.budget)}`],
      ['총지출', won(s.expense.actual), `예산 ${won(s.expense.budget)}`],
      ['현재 잔액', won(s.balance), '세부내역 기준'],
      ['미분류', `${unclassified}건`, unclassified ? '항목 지정 필요' : '모두 분류됨'],
    ];
    $('#cgmaAccCards').innerHTML = cards.map(([label, value, hint], i) => `<article${i === 3 && unclassified ? ' data-warn="true"' : ''}><span>${label}</span><strong>${esc(value)}</strong><small>${esc(hint)}</small></article>`).join('');
    if (summaryRoot) summaryRoot.innerHTML = '';
    const checks = $('#cgmaAccChecks');
    checks.hidden = !isManager() || !s.checks.length;
    checks.innerHTML = s.checks.map(check => `<li>${esc(check.message)}</li>`).join('');
  }

  function renderEmpty() {
    const box = $('#cgmaAccEmpty');
    box.hidden = !data.empty;
    if (!data.empty) return;
    if (!isManager()) { box.innerHTML = `<p>${esc(year)}년 회계자료가 아직 등록되지 않았습니다.</p>`; return; }
    box.innerHTML = `<p><strong>${esc(year)}년 장부가 비어 있습니다.</strong></p>${data.importAvailable ? `<p>기존 구글시트의 ‘세부내역${esc(year)}’·‘예결산${esc(year)}’ 탭(예산·세부내역·통장현황)을 한 번만 옮겨 옵니다. 옮긴 뒤에는 이 화면이 원본입니다.</p><button type="button" class="primary" id="cgmaAccImport">기존 시트 자료 가져오기 (1회)</button> ` : ''}<button type="button" id="cgmaAccStartYear">${esc(year)}년 새로 시작</button>`;
  }

  function budgetRows(section) {
    return section.items.map(group => {
      const rate = group.rate == null ? '—' : `${group.rate}%`;
      const over = group.direction === 'out' && group.budget > 0 && group.actual > group.budget;
      const lines = isManager() && group.lines.length
        ? `<div class="cgma-acc-lines">${group.lines.map(line => `<span><button type="button" class="link" data-budget-edit="${esc(line.id)}">${esc(line.basis || '산출근거 없음')} · ${won(line.budget)} ✎</button> <button type="button" class="link danger" data-budget-delete="${esc(line.id)}" aria-label="${esc(group.name)} 예산줄 삭제">삭제</button></span>`).join('')}</div>`
        : `<div class="cgma-acc-basis">${esc(group.lines.map(line => line.basis).filter(Boolean).join(' / '))}</div>`;
      return `<tr${group.unclassified ? ' data-unclassified="true"' : ''}${over ? ' data-over="true"' : ''}><th scope="row">${esc(group.name)}${lines}</th><td class="num">${won(group.budget)}</td><td class="num">${won(group.actual)}</td><td class="num">${won(group.remaining)}</td><td class="num">${rate}</td></tr>`;
    }).join('') || '<tr><td colspan="5" class="empty">예산 항목이 없습니다.</td></tr>';
  }
  function renderBudget() {
    const s = data.summary;
    const table = (title, section) => `<h3>${title}</h3><div class="cgma-acc-table"><table><thead><tr><th>항목 · 산출근거</th><th>예산액</th><th>${title === '수입' ? '수입액' : '지출액'}</th><th>잔액</th><th>집행률</th></tr></thead><tbody>${budgetRows(section)}</tbody><tfoot><tr><th>합계</th><td class="num">${won(section.budget)}</td><td class="num">${won(section.actual)}</td><td class="num">${won(section.budget - section.actual)}</td><td></td></tr></tfoot></table></div>`;
    const add = isManager() ? `<details class="cgma-acc-form-wrap"><summary>+ 예산 항목 추가</summary><form id="cgmaAccBudgetForm" class="cgma-acc-form"><label>구분<select name="direction"><option value="out">지출</option><option value="in">수입</option></select></label><label>항목명<input name="name" maxlength="40" required placeholder="예: 후원금"></label><label class="wide">산출근거<input name="basis" maxlength="200" placeholder="예: 면민의 날 후원"></label><label>예산액(원)<input name="budget" inputmode="numeric" value="0"></label><div class="cgma-acc-form-buttons"><button type="submit" class="primary">추가</button></div></form><p class="cgma-acc-note">같은 이름으로 여러 줄을 만들면 한 항목으로 묶어 집계합니다. 항목명을 바꾸면 그 항목의 거래도 함께 바뀝니다.</p></details>` : '';
    return table('수입', s.income) + table('지출', s.expense) + add + `<p class="cgma-acc-note">집행액은 세부내역의 ‘항목’ 이름으로 자동 합산합니다.</p>`;
  }

  function renderLedger() {
    const categories = [...new Set(data.entries.map(entry => entry.category || UNCLASSIFIED))];
    const needle = filter.q.toLocaleLowerCase('ko-KR');
    const known = { in:new Set(categoriesFor('수입')), out:new Set(categoriesFor('지출')) };
    const isUnclassified = entry => entry.direction !== 'opening' && (!entry.category || !known[entry.direction]?.has(entry.category));
    const rows = data.entries.filter(entry => {
      if (filter.kind && entry.kind !== filter.kind) return false;
      if (filter.category === UNCLASSIFIED && !isUnclassified(entry)) return false;
      if (filter.category && filter.category !== UNCLASSIFIED && entry.category !== filter.category) return false;
      if (needle && !`${entry.description} ${entry.category}`.toLocaleLowerCase('ko-KR').includes(needle)) return false;
      return true;
    }).slice().reverse();
    const actions = entry => !isManager() ? '' : entry.direction === 'opening' ? '<td></td>' : `<td class="cgma-acc-row-actions"><button type="button" data-edit="${esc(entry.id)}">수정</button><button type="button" data-delete="${esc(entry.id)}">삭제</button></td>`;
    const tools = `<div class="cgma-acc-filters"><label>구분<select data-filter="kind"><option value="">전체</option><option>수입</option><option>지출</option></select></label><label>항목<select data-filter="category"><option value="">전체</option><option>${UNCLASSIFIED}</option>${categories.filter(c => c !== UNCLASSIFIED).map(c => `<option>${esc(c)}</option>`).join('')}</select></label><label class="wide">검색<input type="search" data-filter="q" placeholder="내역·항목" value="${esc(filter.q)}"></label><span>${rows.length}건</span></div>`;
    const body = rows.map(entry => `<tr${isUnclassified(entry) ? ' data-unclassified="true"' : ''}><td>${esc(entry.date ? entry.date.slice(2).replaceAll('-', '.') : '')}</td><td>${esc(entry.kind)}</td><td>${esc(entry.category || UNCLASSIFIED)}</td><td class="desc">${esc(entry.description)}</td><td class="num ${entry.amount < 0 ? 'out' : 'in'}">${num(entry.amount)}</td><td class="num">${num(entry.balance)}</td>${actions(entry)}</tr>`).join('') || `<tr><td colspan="${isManager() ? 7 : 6}" class="empty">조건에 맞는 내역이 없습니다.</td></tr>`;
    queueMicrotask(() => { root.querySelectorAll('select[data-filter]').forEach(input => { input.value = filter[input.dataset.filter] || ''; }); });
    return `${tools}<div class="cgma-acc-table"><table class="ledger"><thead><tr><th>일자</th><th>구분</th><th>항목</th><th>내역</th><th>금액</th><th>잔액</th>${isManager() ? '<th>관리</th>' : ''}</tr></thead><tbody>${body}</tbody></table></div><p class="cgma-acc-note">최근 거래가 위에 보입니다.</p>`;
  }

  function renderAccounts() {
    const manage = isManager();
    const rows = data.accounts.map(account => `<tr><th scope="row">${esc(account.purpose)}</th><td>${esc(account.bank)}</td><td>${esc(account.number)}</td><td class="num">${account.balance == null ? '확인필요' : won(account.balance)}</td><td>${esc(account.note)}</td>${manage ? `<td class="cgma-acc-row-actions"><button type="button" data-account-edit="${esc(account.id)}">수정</button><button type="button" data-account-delete="${esc(account.id)}">삭제</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="${manage ? 6 : 5}" class="empty">등록된 통장이 없습니다.</td></tr>`;
    const form = manage ? `<details class="cgma-acc-form-wrap" id="cgmaAccAccountWrap"${editingAccount ? ' open' : ''}><summary>${editingAccount ? '✎ 통장 수정' : '+ 통장 추가'}</summary><form id="cgmaAccAccountForm" class="cgma-acc-form"><label>용도<input name="purpose" required value="${esc(editingAccount?.purpose)}"></label><label>은행<input name="bank" required value="${esc(editingAccount?.bank)}"></label><label>계좌번호<input name="number" value="${esc(editingAccount?.number)}"></label><label>잔액(원)<input name="balance" inputmode="numeric" placeholder="비우면 확인필요" value="${editingAccount?.balance == null ? '' : esc(editingAccount.balance)}"></label><label class="wide">비고<input name="note" value="${esc(editingAccount?.note)}"></label><div class="cgma-acc-form-buttons"><button type="submit" class="primary">${editingAccount ? '수정 저장' : '추가'}</button>${editingAccount ? '<button type="button" id="cgmaAccAccountCancel">취소</button>' : ''}</div></form></details>` : '';
    return `<div class="cgma-acc-table"><table><thead><tr><th>용도</th><th>은행</th><th>계좌번호</th><th>잔액</th><th>비고</th>${manage ? '<th>관리</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>${form}<p class="cgma-acc-note">${manage ? '통장 잔액은 은행 잔액을 확인해 직접 기재합니다.' : '회원 화면에서는 계좌번호 뒤 4자리만 표시합니다.'}</p>`;
  }

  async function renderAudit() {
    const panel = $('#cgmaAccPanel');
    panel.innerHTML = '<p class="cgma-acc-note">변경이력을 불러오는 중입니다.</p>';
    try {
      const { items } = await request('/audit');
      panel.innerHTML = `<div class="cgma-acc-table"><table><thead><tr><th>일시</th><th>작업</th><th>담당</th><th>내용</th></tr></thead><tbody>${items.map(item => { let detail = ''; try { const d = JSON.parse(item.detail); detail = d.description || d.after?.description || d.removed?.description || d.name || d.after?.name || d.removed?.name || (d.year ? `${d.year}년` : ''); } catch {} return `<tr><td>${esc(new Date(item.created_at).toLocaleString('ko-KR'))}</td><td>${esc(ACTION_LABEL[item.action] || item.action)}</td><td>${esc(item.actor)}</td><td class="desc">${esc(detail)}</td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">변경이력이 없습니다.</td></tr>'}</tbody></table></div><p class="cgma-acc-note">삭제·수정 전 내용은 이력에 남아 있어 필요하면 되살릴 수 있습니다.</p>`;
    } catch (error) { panel.innerHTML = `<p class="cgma-acc-note">${esc(error.message)}</p>`; }
  }

  function renderPanel() {
    root.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.tab === tab)));
    if (tab === 'audit') return renderAudit();
    $('#cgmaAccPanel').innerHTML = tab === 'ledger' ? renderLedger() : tab === 'accounts' ? renderAccounts() : renderBudget();
  }

  function fillCategory(selected = '') {
    const form = $('#cgmaAccForm');
    form.elements.category.innerHTML = `<option value="">(항목 선택)</option>` + categoriesFor(form.elements.kind.value).map(name => `<option${name === selected ? ' selected' : ''}>${esc(name)}</option>`).join('');
  }
  function resetForm() {
    editing = null;
    const form = $('#cgmaAccForm');
    form.reset(); form.elements.date.value = year === today().slice(0, 4) ? today() : `${year}-12-31`;
    fillCategory();
    $('#cgmaAccFormTitle').textContent = '+ 수입·지출 입력';
    form.querySelector('[type="submit"]').textContent = '저장';
    $('#cgmaAccCancel').hidden = true;
  }
  function startEdit(id) {
    const entry = data.entries.find(item => item.id === id);
    if (!entry) return;
    editing = entry;
    const form = $('#cgmaAccForm');
    $('#cgmaAccFormWrap').open = true;
    form.elements.date.value = entry.date;
    form.elements.kind.value = entry.kind === '수입' ? '수입' : '지출';
    fillCategory(entry.category);
    form.elements.description.value = entry.description;
    form.elements.amount.value = Math.abs(entry.amount);
    $('#cgmaAccFormTitle').textContent = `✎ ${entry.date} ${entry.description} 수정`;
    form.querySelector('[type="submit"]').textContent = '수정 저장';
    $('#cgmaAccCancel').hidden = false;
    form.scrollIntoView({ behavior:'smooth', block:'nearest' });
  }

  async function refresh(silent = false) {
    if (!silent) { state('불러오는 중'); message('회계자료를 확인하고 있습니다.'); }
    try {
      data = await request();
      year = data.year;
      $('#cgmaAccYear').innerHTML = data.years.map(y => `<option value="${esc(y)}"${y === year ? ' selected' : ''}>${esc(y)}년</option>`).join('');
      $('#cgmaAccRole').textContent = isManager() ? '· 총무 관리' : '· 회원 열람';
      $('#cgmaAccFormWrap').hidden = !isManager() || data.empty;
      $('#cgmaAccNewYear').hidden = !isManager() || data.empty;
      root.querySelector('[data-tab="audit"]').hidden = !isManager();
      if (isManager() && !editing) resetForm();
      renderEmpty(); renderCards(); renderPanel();
      if (!silent) message(`${year}년 자료를 불러왔습니다. (${new Date(data.checkedAt).toLocaleString('ko-KR')})`);
      state('운영');
    } catch (error) {
      message(error.status === 401 ? '로그인이 필요합니다.' : error.code === 'CGMA_ACCOUNTING_MEMBER_REQUIRED' ? '청계면상인회 정회원 계정으로 로그인해야 볼 수 있습니다.' : error.message, true);
      state('확인 필요');
      root.dispatchEvent(new CustomEvent('cgma-accounting-error', { detail:{ status:error.status, code:error.code } }));
    }
  }

  function submitEntry(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = { date:form.elements.date.value, kind:form.elements.kind.value, category:form.elements.category.value, description:form.elements.description.value.trim(), amount:digits(form.elements.amount.value) };
    if (!payload.category && !confirm('항목을 고르지 않으면 ‘미분류’로 저장됩니다. 계속할까요?')) return;
    const target = editing;
    return act('저장', async () => {
      if (target) await request(`/entries/${target.id}`, { method:'PUT', body:JSON.stringify({ ...payload, version:target.version }) });
      else await request('/entries', { method:'POST', body:JSON.stringify(payload) });
      editing = null;
    }, target ? '수정했습니다.' : '저장했습니다.');
  }
  function removeEntry(id) {
    const entry = data.entries.find(item => item.id === id);
    if (!entry || !confirm(`${entry.date} ${entry.description} (${num(entry.amount)}원)을 삭제할까요?`)) return;
    return act('삭제', async () => { await request(`/entries/${id}`, { method:'DELETE', body:JSON.stringify({ version:entry.version }) }); if (editing?.id === id) editing = null; }, '삭제했습니다.');
  }
  const budgetLine = id => (data.budgetItems || []).find(item => item.id === id);
  function editBudget(id) {
    const item = budgetLine(id); if (!item) return;
    const name = prompt('항목명', item.name); if (name === null) return;
    const basis = prompt(`${name} 산출근거`, item.basis || ''); if (basis === null) return;
    const amount = prompt(`${name} 예산액(원)`, String(item.budget || 0)); if (amount === null) return;
    return act('예산 저장', () => request(`/budget/${id}`, { method:'PUT', body:JSON.stringify({ name, basis, budget:digits(amount), version:item.version }) }), `${name} 예산을 수정했습니다.`);
  }
  function deleteBudget(id) {
    const item = budgetLine(id); if (!item || !confirm(`${item.name}(${item.basis || '산출근거 없음'}) 예산줄을 삭제할까요?\n이 이름의 예산줄이 모두 없어지면 해당 거래는 ‘미분류’로 보입니다.`)) return;
    return act('예산 삭제', () => request(`/budget/${id}`, { method:'DELETE', body:JSON.stringify({ version:item.version }) }), '예산줄을 삭제했습니다.');
  }
  function submitAccount(event) {
    event.preventDefault();
    const f = event.currentTarget.elements;
    const payload = { purpose:f.purpose.value, bank:f.bank.value, number:f.number.value, balance:f.balance.value.trim() === '' ? '' : digits(f.balance.value), note:f.note.value };
    const target = editingAccount;
    return act('통장 저장', async () => { if (target) await request(`/accounts/${target.id}`, { method:'PUT', body:JSON.stringify({ ...payload, version:target.version }) }); else await request('/accounts', { method:'POST', body:JSON.stringify(payload) }); editingAccount = null; }, '통장현황을 저장했습니다.');
  }
  function newYear(defaultYear) {
    const target = prompt('시작할 연도', defaultYear); if (!target) return;
    if (!confirm(`${target}년 장부를 시작할까요?\n직전 연도 예산 항목을 복사하고, 직전 연도 잔액을 이월금으로 넣습니다.`)) return;
    return act('새 연도 시작', async () => { await request('/years', { method:'POST', body:JSON.stringify({ year:target }) }); year = target; }, `${target}년 장부를 시작했습니다.`);
  }

  renderShell();
  $('#cgmaAccRefresh').addEventListener('click', () => refresh(false));
  $('#cgmaAccPrint').addEventListener('click', () => window.print());
  $('#cgmaAccNewYear').addEventListener('click', () => newYear(String(Math.max(...data.years.map(Number)) + 1)));
  $('#cgmaAccYear').addEventListener('change', event => { year = event.target.value; editing = null; refresh(false); });
  $('#cgmaAccForm').addEventListener('submit', submitEntry);
  $('#cgmaAccForm').addEventListener('change', event => { if (event.target.name === 'kind') fillCategory(); });
  $('#cgmaAccCancel').addEventListener('click', resetForm);
  root.addEventListener('submit', event => {
    if (event.target.id === 'cgmaAccBudgetForm') { event.preventDefault(); const f = event.target.elements; return act('예산 추가', () => request('/budget', { method:'POST', body:JSON.stringify({ direction:f.direction.value, name:f.name.value, basis:f.basis.value, budget:digits(f.budget.value) }) }), '예산 항목을 추가했습니다.'); }
    if (event.target.id === 'cgmaAccAccountForm') return submitAccount(event);
  });
  root.addEventListener('click', event => {
    const t = event.target.closest('button'); if (!t || !root.contains(t)) return;
    if (t.dataset.tab) { tab = t.dataset.tab; return renderPanel(); }
    if (t.dataset.edit) return startEdit(t.dataset.edit);
    if (t.dataset.delete) return removeEntry(t.dataset.delete);
    if (t.dataset.budgetEdit) return editBudget(t.dataset.budgetEdit);
    if (t.dataset.budgetDelete) return deleteBudget(t.dataset.budgetDelete);
    if (t.dataset.accountEdit) { editingAccount = data.accounts.find(a => a.id === t.dataset.accountEdit) || null; return renderPanel(); }
    if (t.dataset.accountDelete) { const a = data.accounts.find(x => x.id === t.dataset.accountDelete); if (a && confirm(`${a.purpose}(${a.bank}) 통장을 목록에서 삭제할까요?`)) act('통장 삭제', () => request(`/accounts/${a.id}`, { method:'DELETE', body:JSON.stringify({ version:a.version }) }), '삭제했습니다.'); return; }
    if (t.id === 'cgmaAccAccountCancel') { editingAccount = null; return renderPanel(); }
    if (t.id === 'cgmaAccImport') { const sheetUrl = prompt(`기존 구글시트 주소를 붙여 넣어 주세요.\n‘세부내역${year}’·‘예결산${year}’ 탭을 한 번만 가져옵니다.`); if (sheetUrl) act('가져오기', async () => { const r = await request('/import', { method:'POST', body:JSON.stringify({ year, sheetUrl }) }); message(`거래 ${r.entries}건, 예산 ${r.budgetItems}줄을 가져왔습니다. 잔액 ${won(r.balance)}`); }); return; }
    if (t.id === 'cgmaAccStartYear') return newYear(year);
  });
  root.addEventListener('input', event => { if (event.target.dataset?.filter === 'q') { filter.q = event.target.value || ''; const pos = event.target.selectionStart; renderPanel(); const input = root.querySelector('[data-filter="q"]'); input?.focus(); input?.setSelectionRange(pos, pos); } });
  root.addEventListener('change', event => { const key = event.target.dataset?.filter; if (key && key !== 'q') { filter[key] = event.target.value; renderPanel(); } });
  await refresh(false);
  return { refresh };
}
