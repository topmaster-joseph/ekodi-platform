// 저장 진행 안내(2026-12-07): 화면 어디를 보고 있어도 보이도록 아래쪽 가운데에 떠 있는 안내.
// 2026-12-21 회장 요청: 저장하는 동안 「저장 중」을 보이게. 마이페이지 틀(iframe) 안에서는 틀 아래에 가려지므로 같은 주소의 바깥 창(보고 있는 화면)에 띄운다.
function toastDocument(){try{const top=window.top;if(top&&top!==window&&top.document&&top.document.body)return top.document}catch{}return document}
function saveToast(text,kind='busy'){if(typeof document==='undefined')return;const doc=toastDocument();let el=doc.getElementById('ekodiSaveToast');if(!el){el=doc.createElement('div');el.id='ekodiSaveToast';el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.style.cssText='position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483000;max-width:min(92vw,560px);padding:12px 20px;border-radius:999px;font:700 15px/1.35 system-ui,-apple-system,"Malgun Gothic",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);transition:opacity .2s;text-align:center';doc.body.append(el)}clearTimeout(el._ekodiTimer);const color={busy:'#1f3a5f',ok:'#1d6b3d',error:'#a23b2b'}[kind]||'#1f3a5f';el.style.background=color;el.style.color='#fff';el.textContent=(kind==='busy'?'⏳ ':kind==='ok'?'✓ ':'⚠ ')+String(text||'');el.hidden=false;el.style.opacity='1';el.dataset.kind=kind;if(kind!=='busy')el._ekodiTimer=setTimeout(()=>{el.style.opacity='0';el._ekodiTimer=setTimeout(()=>{el.hidden=true},250)},kind==='error'?6000:2500)}
// 청계면상인회 수입·지출 화면 — 총무용(관리)과 회원용(열람)이 같은 모듈을 쓴다.
// 권한은 서버가 최종 판단한다(회원 토큰으로는 수정 API가 403). 원본은 에코디 DB.
// 브라우저 팝업(prompt/confirm)은 모바일·앱 내 브라우저에서 막히므로 쓰지 않는다. 모든 입력·확인은 화면 안에서 한다.
const API = '/storage/api/control/storage/google/cheonggye-accounting';
const STYLE = '/cgma/admin/assets/cgma-accounting.css?v=20261221-saving';
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
const won = value => `${Number(value || 0).toLocaleString('ko-KR')}원`;
  // 잔액 부호: 수입은 '들어온 돈 − 예산'(더 걷히면 +), 지출은 '예산 − 쓴 돈'(더 쓰면 −). 음수는 빨간색.
  const signedWon = value => `<span class="${value < 0 ? 'cgma-acc-neg' : ''}">${won(value)}</span>`;
  const remainOf = (direction, budget, actual) => (direction === 'in' ? actual - budget : budget - actual);
const num = value => Number(value || 0).toLocaleString('ko-KR');
const digits = value => String(value ?? '').replace(/[^\d]/g, '');
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const UNCLASSIFIED = '미분류';
const CANARY_YEAR = '2000'; // 점검용 연도(cgma-accounting-control.js CANARY_YEAR와 같은 값)
// 세부내역 일자는 yy.mm.dd. (예: 26.01.05.) — 회장 요청 2026-12-09.
export function ledgerDate(value){const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[1].slice(2)}.${m[2]}.${m[3]}.`:String(value||'')}
// 2026-12-28 회장 지시: 회계연도는 전년 12월 1일 ~ 그해 11월 30일.
export const fiscalPeriod = y => `${Number(y) - 1}.12.1. ~ ${y}.11.30.`;
const NEW_CATEGORY = '__new__'; // 항목 선택칸의 '+ 새 항목 추가' 값
const ACTION_LABEL = { 'entry-create':'거래 입력', 'entry-update':'거래 수정', 'entry-delete':'거래 삭제', 'budget-create':'예산항목 추가', 'budget-update':'예산 수정', 'budget-delete':'예산항목 삭제', 'account-create':'통장 추가', 'account-update':'통장 수정', 'account-delete':'통장 삭제', 'account-restore':'통장 되살리기', 'fiscal-year-migration':'회계연도 변경(12월~11월)', 'year-create':'새 연도 시작', 'sheet-import':'시트 자료 가져오기', 'settings-update':'원본 문서 링크' };
// 2026-12-19 회장 요청: 탭 순서 총괄표 · 세부내역 · 통장현황 · 설정 · 변경이력, '예산 대비 집행' → '총괄표'.
const TABS = [['budget','총괄표'], ['ledger','세부내역'], ['accounts','통장현황'], ['settings','설정', true], ['audit','변경이력', true]];

function installStyle() {
  if (document.querySelector('link[data-cgma-accounting-style]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = STYLE; link.dataset.cgmaAccountingStyle = 'true';
  document.head.append(link);
}

// viewAs:'member' — 2026-12-20 회장 요청: 마이페이지(회원 화면)에서는 관리자라도 수정·추가·삭제·설정 없이 회원 화면만. 관리는 사이트관리·플랫폼관리에서.
export async function mountCgmaAccounting({ root, getToken, state = () => {}, summaryRoot = null, viewAs = 'auto' }) {
  if (!root || typeof getToken !== 'function') throw new Error('CGMA_ACCOUNTING_CONTEXT_REQUIRED');
  installStyle();
  // 첫 화면: 주소의 ?tab= 이 있으면 그 탭, 없으면 총무는 세부내역(입력·수정), 회원은 총괄표.
  const requestedTab = (() => { try { return new URL(location.href).searchParams.get('tab') || ''; } catch { return ''; } })();
  // ?year=YYYY opens that year directly (e.g. the 점검용 2000년 ledger); the server decides what the year holds.
  const requestedYear = (() => { try { const y = new URL(location.href).searchParams.get('year') || ''; return /^20\d{2}$/.test(y) ? y : ''; } catch { return ''; } })();
  let data = null, year = requestedYear, tab = '', busy = false;
  // 저장 중에는 누른 버튼을 「○○ 중…」으로 바꾸고 잠근다(두 번 눌림 방지). 마지막으로 누른 버튼을 기억해 둔다.
  let lastButton = null, lastButtonAt = 0;
  function markBusy(label) {
    const button = lastButton && lastButton.isConnected && Date.now() - lastButtonAt < 3000 ? lastButton : null;
    lastButton = null;
    if (!button) return () => {};
    const html = button.innerHTML, disabled = button.disabled;
    button.disabled = true; button.setAttribute('aria-busy', 'true'); button.classList.add('is-saving');
    if (!button.classList.contains('basis-line') && button.textContent.trim().length > 1) button.textContent = `${label} 중…`;
    return () => { if (!button.isConnected) return; button.innerHTML = html; button.disabled = disabled; button.removeAttribute('aria-busy'); button.classList.remove('is-saving'); };
  }
  let filter = { kind:'', category:'', q:'' };
  let editing = null, editingBudget = '', editingAccount = null, armed = '';
  // 증빙을 펼친 거래 id(수입·지출 줄 🧾 버튼).
  let receiptOpen = '';
  // 표 안 입력줄의 작성 중 값: 검색·필터로 표를 다시 그려도 입력한 내용이 사라지지 않게 보관한다.
  let newDraft = {}, editDraft = {};
  const $ = selector => root.querySelector(selector);
  const isManager = () => viewAs !== 'member' && data?.role === 'manager';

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
  const message = (text, error = false) => { const el = $('#cgmaAccMessage'); if (el) { el.textContent = text || ''; el.dataset.error = error ? 'true' : 'false'; el.hidden = !text; } };
  async function act(label, work, done) {
    if (busy) return; busy = true; const restore = markBusy(label); state(`${label} 중`); message(`${label} 중입니다…`); saveToast(`${label} 중입니다…`, 'busy');
    // work()가 서버 응답 객체를 돌려주면 안내 문구로 쓰지 않는다(문자열만 안내).
    try { const note = await work(); if (note?.painted !== true) await refresh(true); const doneText = typeof note === 'string' && note ? note : done || '저장했습니다.'; message(doneText); saveToast(doneText, 'ok'); state('저장됨'); }
    catch (error) { message(error.message, true); saveToast(`${label} 실패: ${error.message}`, 'error'); state(`${label} 실패`); if (error.code === 'CGMA_ACCOUNTING_CONFLICT' || error.code === 'CGMA_ACCOUNTING_SHEET_CHANGED') await refresh(true); }
    finally { busy = false; restore(); }
  }
  // 삭제 같은 되돌리기 어려운 동작은 같은 버튼을 한 번 더 눌러 확정한다(팝업 없음).
  function confirmTwice(key, button) {
    if (armed === key) { armed = ''; return true; }
    armed = key;
    root.querySelectorAll('[data-armed="true"]').forEach(el => { el.dataset.armed = 'false'; el.textContent = el.dataset.label || el.textContent; });
    button.dataset.label = button.dataset.label || button.textContent;
    button.dataset.armed = 'true'; button.textContent = '한 번 더 누르면 삭제';
    setTimeout(() => { if (armed === key) { armed = ''; if (button.isConnected) { button.dataset.armed = 'false'; button.textContent = button.dataset.label; } } }, 4000);
    return false;
  }
  const categoriesFor = kind => [...new Set((data?.budgetItems || []).filter(item => item.direction === (kind === '수입' ? 'in' : 'out')).map(item => item.name))];
  // 2026-12-19 회장 요청: 시작 잔액(이월) 줄은 '수입 / 전년도 이월금'으로 보인다. 전년도 이월금은 새 거래 항목으로 고르지 않는다.
  const CARRY_IN = '전년도 이월금';
  const CARRY_OUT = '차년도 이월금';
  // 2026-12-19 회장 결정: 전년도 이월금·차년도 이월금은 일자 없이, 전년도 이월금은 맨 위, 차년도 이월금은 맨 아래.
  const isCarryRow = entry => entry.direction === 'opening' || entry.direction === 'carry-out';
  const isCarryIn = name => name === CARRY_IN || name === '이월금';
  const shownKind = entry => (entry.direction === 'opening' ? '수입' : entry.kind);
  const shownCategory = entry => (entry.direction === 'opening' ? CARRY_IN : entry.category);

  function renderShell() {
    root.innerHTML = `<section class="cgma-acc" aria-live="polite">
      <header class="cgma-acc-top">
        <!-- 2026-12-20 회장 요청: 연도(2026·2027…)를 고르는 칸 대신 탭 버튼으로 바로 — 누르면 그 해 총괄표, 아래 탭에서 세부내역 -->
        <nav id="cgmaAccYears" class="cgma-acc-years" role="tablist" aria-label="연도"></nav>
        <!-- 2026-12-09 회장 요청: 조회 연도·원본 문서·새로고침·인쇄를 한 줄로 -->
        <div class="cgma-acc-toolbar"><label class="cgma-acc-year" hidden><span>조회 연도</span><select id="cgmaAccYear" aria-label="조회 연도"></select></label>
          <a id="cgmaAccSource" class="button" target="_blank" rel="noopener noreferrer" hidden>원본 문서 ↗</a>
          <button type="button" id="cgmaAccRefresh" title="새로고침">↻</button>
          <button type="button" id="cgmaAccPrint">인쇄</button>
        </div>
      </header>
      <div class="cgma-acc-cards" id="cgmaAccCards"></div>
      <p id="cgmaAccMessage" class="cgma-acc-message" role="status" hidden></p>
      <ul class="cgma-acc-checks" id="cgmaAccChecks" hidden></ul>
      <div id="cgmaAccEmpty" class="cgma-acc-empty" hidden></div>
      <nav class="cgma-acc-tabs" role="tablist" aria-label="수입·지출 메뉴">${TABS.map(([key, label, manager]) => `<button type="button" role="tab" data-tab="${key}"${manager ? ' data-manager-only="true" hidden' : ''}>${label}</button>`).join('')}</nav>
      <div class="cgma-acc-panel-wrap"><div id="cgmaAccLoading" class="cgma-acc-loading" role="status" hidden><span class="spinner" aria-hidden="true"></span><span>회계자료를 불러오는 중입니다…</span></div><div id="cgmaAccPanel" class="cgma-acc-panel"></div></div>
    </section>`;
  }

  function renderCards() {
    const s = data.summary;
    const unclassified = s.unclassified.length;
    const cards = [
      // 2026-12-09 회장 요청: 총수입·총지출·현재 잔액 세 칸을 한 줄로, 아래 작은 글씨 없이. 미분류는 있을 때만 경고로.
      ['총수입', won(s.income.actual), 'in'],
      ['총지출', won(s.spent ?? s.expense.actual), 'out'],
      ['현재 잔액', won(s.balance), 'balance'],
    ];
    $('#cgmaAccCards').innerHTML = cards.map(([label, value, tone]) => `<article data-tone="${tone}"><span>${label}</span><strong>${esc(value)}</strong></article>`).join('')
      + (unclassified ? `<article class="cgma-acc-unclassified" data-tone="warn" data-jump="unclassified" role="button" tabindex="0"><span>미분류</span><strong>${unclassified}건</strong></article>` : '');
    if (summaryRoot) summaryRoot.innerHTML = '';
    const checks = $('#cgmaAccChecks');
    const list = s.checks.filter(check => check.code !== 'UNCLASSIFIED');
    // 원본 시트 동기화 상태(총무에게만): 연결 실패나 시트에서 불러온 사실을 알린다.
    const sync = data.sync || {};
    if (isManager() && sync.enabled && !sync.ok) list.unshift({ message:sync.code === 'GOOGLE_REAUTH_REQUIRED' ? '원본 시트 연결이 끊겼습니다. ekodi.kr/admin/settings/storage 에서 Google 연결을 다시 승인해 주세요. 그동안 여기서 고친 내용은 연결되면 시트에 기록됩니다.' : `원본 시트와 동기화하지 못했습니다(${sync.stage === 'push' ? '웹→시트 기록' : '시트→웹 불러오기'}${sync.status ? ` · ${sync.status}` : ''}${sync.reason ? ` · ${sync.reason}` : ''}). 잠시 후 새로고침해 주세요.` });
    if (isManager() && sync.enabled && sync.ok && sync.available === false) list.unshift({ message:`원본 시트에 ${data.year}년 탭(세부내역${data.year}·예결산${data.year})이 없어 이 연도는 웹에만 저장됩니다.` });
    if (isManager() && sync.pulled) list.unshift({ message:'원본 시트에서 바뀐 내용을 불러왔습니다.' });
    checks.hidden = !isManager() || !list.length;
    checks.innerHTML = list.map(check => `<li>${esc(check.message)}</li>`).join('');
  }

  function renderEmpty() {
    const box = $('#cgmaAccEmpty');
    box.hidden = !data.empty;
    if (!data.empty) return;
    if (!isManager()) { box.innerHTML = `<p>${esc(year)}년 회계자료가 아직 등록되지 않았습니다.</p>`; return; }
    box.innerHTML = `<p><strong>${esc(year)}년 장부가 비어 있습니다.</strong></p>
      ${data.importAvailable ? `<form id="cgmaAccImportForm" class="cgma-acc-inline"><label class="grow">기존 구글시트 주소 (‘세부내역${esc(year)}’·‘예결산${esc(year)}’ 탭을 1회 가져옵니다)<input name="sheetUrl" type="url" required placeholder="https://docs.google.com/spreadsheets/d/…"></label><button type="submit" class="primary">가져오기</button></form>` : ''}
      <form id="cgmaAccStartForm" class="cgma-acc-inline"><label>새로 시작할 연도<input name="year" inputmode="numeric" value="${esc(year)}" maxlength="4"></label><button type="submit">새로 시작</button></form>`;
  }

  // ── 총괄표(예산 대비 집행) ──
  function budgetEditor(line, group, cols = 6) {
    return `<tr class="cgma-acc-editing"><td colspan="${cols}"><form class="cgma-acc-inline" data-budget-form="${esc(line.id)}">
      <label>항목명<input name="name" value="${esc(group.name)}" maxlength="40" required></label>
      <label class="grow">산출근거<input name="basis" value="${esc(line.basis)}" maxlength="200"></label>
      ${group.auto === 'reserve' ? `<label>예산액(원)<input name="budget" inputmode="numeric" value="${esc(group.budget)}" readonly aria-describedby="cgmaAccReserveNote"></label>` : `<label>예산액(원)<input name="budget" inputmode="numeric" value="${esc(line.budget)}"></label>`}
      <div class="cgma-acc-buttons"><button type="submit" class="primary">저장</button><button type="button" data-budget-cancel="1">취소</button><button type="button" class="danger" data-budget-delete="${esc(line.id)}">삭제</button></div>
    </form><p class="cgma-acc-note">항목명을 바꾸면 이 항목으로 기록된 거래도 함께 바뀝니다.</p>${group.auto === 'reserve' ? '<p class="cgma-acc-note" id="cgmaAccReserveNote">예비비 예산액은 매년 자동으로 맞춥니다(수입예산 합계 − 다른 지출예산 합계). 다른 항목 예산을 고치면 함께 바뀝니다.</p>' : ''}</td></tr>`;
  }
  // 산출근거 칸: 줄마다 한 줄(관리자는 눌러서 그 자리에서 수정).
  function basisCell(group) {
    const basis = group.lines.map(line => line.basis).filter(Boolean).join(' / ');
    if (!group.lines.length && group.auto === 'reserve') return `<span class="basis-line auto"><span class="text">${esc(group.autoBasis)}</span></span>`;
    if (!group.lines.length) return basis ? `<span class="basis-line"><span class="text">${esc(basis)}</span></span>` : '<span class="cgma-acc-basis">—</span>';
    // 2026-12-21: 예비비는 자동(수입예산 − 다른 지출예산). 저장된 산출근거가 이름 그대로(예비비)거나 비어 있으면 자동 설명을 보인다.
    const autoLine = group.auto === 'reserve' && !group.lines.some(line => line.basis && line.basis !== group.name) ? `<li class="auto"><span class="basis-line auto" title="${esc(group.autoBasis)}"><span class="text">${esc(group.autoBasis)}</span></span></li>` : '';
    if (autoLine && !isManager()) return `<ul class="cgma-acc-basis-list">${autoLine}</ul>`;
    return `<ul class="cgma-acc-basis-list">${autoLine}${group.lines.map(line => `<li>${isManager() ? `<button type="button" class="basis-line" data-budget-edit="${esc(line.id)}" aria-label="${esc(group.name)} 산출근거 수정" title="${esc(line.basis || '산출근거 없음')}"><span class="text">${esc(line.basis || '산출근거 없음')}</span>${group.lines.length > 1 ? `<span class="amt">${won(line.budget)}</span>` : ''}<span class="pen" aria-hidden="true">✎</span></button>` : `<span class="basis-line" title="${esc(line.basis)}"><span class="text">${esc(line.basis || '—')}</span>${group.lines.length > 1 ? `<span class="amt">${won(line.budget)}</span>` : ''}</span>`}</li>`).join('')}</ul>`;
  }
  // 2026-12-20 회장 요청: 「총괄표」를 누르면 항목 옆에 산출근거가 있는 수입·지출 총괄표를 바로 보인다(별도 수입·지출 탭 없음).
  function renderBudget() {
    const s = data.summary;
    const add = isManager() ? `<details class="cgma-acc-add"><summary>+ 수입·지출 항목 추가</summary><form id="cgmaAccBudgetForm" class="cgma-acc-inline"><label>구분<select name="direction"><option value="out" selected>지출</option><option value="in">수입</option></select></label><label>항목명<input name="name" maxlength="40" required placeholder="예: 후원금"></label><label class="grow">산출근거<input name="basis" maxlength="200" placeholder="예: 면민의 날 후원"></label><label>예산액(원)<input name="budget" inputmode="numeric" value="0"></label><button type="submit" class="primary">추가</button></form></details>` : '';
    return `${summaryTable(s)}${add}<p class="cgma-acc-note">항목 이름을 누르면 그 항목의 세부내역으로 이동합니다. ${isManager() ? '산출근거 줄(✎)을 눌러 항목명·산출근거·예산액을 바로 고칠 수 있습니다. ' : ''}집행액은 세부내역의 ‘항목’ 이름으로 자동 합산합니다.</p>`;
  }
  // 수입·지출 총괄표: 항목 · 산출근거 · 예산액 · 집행액 · 잔액 · 집행률, 소계와 수지 차액.
  // 2026-12-20 회장 요청(12-21): 「구분」 칸 가운데 세로로 있던 수입·지출 표시는 각 묶음 맨 위 머리줄로 옮긴다(휴대폰에서 칸도 넓어짐).
  function summaryTable(s) {
    const rate = (actual, budget) => (budget ? `${Math.round(actual / budget * 1000) / 10}%` : '—');
    const groupHead = kind => `<tr class="group-head" data-kind="${kind === '수입' ? 'in' : 'out'}"><th scope="rowgroup" colspan="6" class="kind">${kind}</th></tr>`;
    const rows = (section, kind) => {
      return groupHead(kind) + section.items.map(group => {
        const editingLine = group.lines.find(line => line.id === editingBudget);
        const row = `<tr${group.unclassified ? ' data-unclassified="true"' : ''}${group.direction === 'out' && group.budget > 0 && group.actual > group.budget ? ' data-over="true"' : ''}><td class="item"><button type="button" class="link" data-jump-category="${esc(group.name)}" data-jump-kind="${kind}" title="${esc(group.name)} 세부내역 보기">${esc(group.name)}</button>${group.lines.some(line => line.basis) ? `<div class="item-basis">${basisCell(group)}</div>` : ''}</td><td class="basis">${basisCell(group)}</td><td class="num">${won(group.budget)}</td><td class="num">${won(group.actual)}</td><td class="num">${group.carry === 'out' ? '—' : signedWon(remainOf(group.direction, group.budget, group.actual))}</td><td class="num">${group.carry === 'out' || group.rate == null ? '—' : `${group.rate}%`}</td></tr>`;
        return row + (editingLine ? budgetEditor(editingLine, group, 6) : '');
      }).join('');
    };
    const subtotal = (section, kind) => `<tr class="subtotal"><th scope="row">${kind} 소계</th><td class="basis"></td><td class="num">${won(section.budget)}</td><td class="num">${won(section.actual)}</td><td class="num">${signedWon(remainOf(kind === '수입' ? 'in' : 'out', section.budget, section.actual))}</td><td class="num">${rate(section.actual, section.budget)}</td></tr>`;
    const diffBudget = s.income.budget - s.expense.budget, diffActual = s.income.actual - s.expense.actual;
    return `<section class="cgma-acc-block"><div class="cgma-acc-block-head"><h3>${esc(year)}년 수입·지출 총괄표</h3><span>${esc(fiscalPeriod(year))} · 예산 대비 집행</span></div><div class="cgma-acc-table"><table class="budget summary with-basis"><thead><tr><th>항목</th><th class="basis-head">산출근거</th><th>예산액</th><th>집행액</th><th>잔액</th><th>집행률</th></tr></thead><tbody>${rows(s.income, '수입')}${subtotal(s.income, '수입')}${rows(s.expense, '지출')}${subtotal(s.expense, '지출')}</tbody><tfoot><tr><th>수지 차액<small class="cgma-acc-foot-sub">수입 − 지출</small></th><td class="basis"></td><td class="num">${diffBudget === 0 ? '<span class="cgma-acc-ok">예산 균형 0원</span>' : `<strong class="cgma-acc-gap">예산 차이 ${won(diffBudget)}</strong>`}</td><td class="num">${diffActual === 0 ? '<span class="cgma-acc-ok">수지 일치 0원</span>' : `<strong class="cgma-acc-gap">수지 차이 ${won(diffActual)}</strong>`}</td><td colspan="2" class="cgma-acc-cash-note">남은 돈 <strong class="cgma-acc-cash">${won(s.carryForward ?? s.balance)}</strong> = 차년도 이월금 · 12월 수입·지출은 다음 해 장부</td></tr></tfoot></table></div></section>`;
  }

  // ── 세부내역 ──
  // 총무는 표 안에서 바로 입력·수정한다: 맨 윗줄이 새 거래 입력줄, ‘수정’을 누르면 그 줄이 입력칸으로 바뀐다.
  // 표 안에는 <form>을 둘 수 없으므로 입력칸은 form 속성으로 표 밖의 빈 폼(cgmaAccNewForm·cgmaAccEditForm)에 연결한다.
  // 오늘이 이 장부의 회계연도(전년 12월 1일 ~ 그해 11월 30일) 안이면 오늘, 아니면 마지막 날을 기본으로 둔다.
  const defaultDate = () => { const t = today(); return t >= `${Number(year) - 1}-12-01` && t <= `${year}-11-30` ? t : `${year}-11-30`; };
  function categoryOptions(kind, current) {
    const options = categoriesFor(kind).filter(name => !isCarryIn(name) && name !== CARRY_OUT);
    const keep = current && !options.includes(current) ? current : '';
    const adding = current === NEW_CATEGORY;
    return `<option value="">미분류</option>${keep && !adding ? `<option value="${esc(keep)}" selected>${esc(keep)} (예산에 없음)</option>` : ''}${options.map(name => `<option value="${esc(name)}"${name === current ? ' selected' : ''}>${esc(name)}</option>`).join('')}<option value="${NEW_CATEGORY}"${adding ? ' selected' : ''}>+ 새 ${kind === '수입' ? '수입' : '지출'}항목 추가…</option>`;
  }
  function editorRow(formId, values, mode) {
    const f = ` form="${formId}"`;
    const kind = values.kind === '수입' ? '수입' : '지출';
    return `<tr class="cgma-acc-rowedit" data-row-mode="${mode}">
      <td><input type="date" name="date"${f} required value="${esc(values.date || defaultDate())}" aria-label="일자"></td>
      <td><select name="kind"${f} aria-label="구분"><option${kind === '수입' ? ' selected' : ''}>수입</option><option${kind === '지출' ? ' selected' : ''}>지출</option></select></td>
      <td class="category"><select name="category"${f} aria-label="항목">${categoryOptions(kind, values.category || '')}</select><input name="newCategory"${f} maxlength="40" placeholder="새 항목명" aria-label="새 항목명" value="${esc(values.newCategory)}"${values.category === NEW_CATEGORY ? '' : ' hidden'}></td>
      <td class="desc"><input name="description"${f} maxlength="300" required placeholder="${mode === 'new' ? '새 거래 내역 입력 후 Enter' : '내역'}" value="${esc(values.description)}" aria-label="내역"></td>
      <td class="num"><input name="amount"${f} inputmode="numeric" required placeholder="금액" value="${esc(values.amount)}" aria-label="금액(원)"></td>
      <td class="num">${mode === 'edit' ? num(values.balance) : ''}</td>
      <td class="cgma-acc-row-actions"><button type="submit"${f} class="primary">${mode === 'new' ? '추가' : '저장'}</button>${mode === 'edit' ? '<button type="button" id="cgmaAccCancel">취소</button>' : ''}</td>
    </tr>`;
  }
  // 이월금 줄 편집: 일자·구분·항목은 고정, 내역·금액만.
  function openingEditorRow(values) {
    const f = ' form="cgmaAccEditForm"';
    return `<tr class="cgma-acc-rowedit" data-row-mode="edit">
      <td class="date">${esc(ledgerDate(values.date))}<input type="hidden" name="date"${f} value="${esc(values.date)}"></td>
      <td>수입<input type="hidden" name="kind"${f} value="이월"></td>
      <td class="category">${CARRY_IN}<input type="hidden" name="category"${f} value="${CARRY_IN}"></td>
      <td class="desc"><input name="description"${f} maxlength="300" required placeholder="내역" value="${esc(values.description)}" aria-label="내역"></td>
      <td class="num"><input name="amount"${f} inputmode="numeric" required placeholder="금액" value="${esc(values.amount)}" aria-label="전년도 이월금(원)"></td>
      <td class="num"></td>
      <td class="cgma-acc-row-actions"><button type="submit"${f} class="primary">저장</button><button type="button" id="cgmaAccCancel">취소</button></td>
    </tr>`;
  }
  // 조회 버튼용 항목 목록: 예산 항목 순서 + 거래에만 있는 항목.
  function ledgerCategories(kind) {
    const kinds = kind ? [kind] : ['수입', '지출'];
    const names = kinds.flatMap(k => categoriesFor(k));
    for (const entry of data.entries) if (entry.direction !== 'opening' && entry.category && (!kind || shownKind(entry) === kind) && !names.includes(entry.category)) names.push(entry.category);
    return [...new Set(names)];
  }
  function renderLedger() {
    const needle = filter.q.toLocaleLowerCase('ko-KR');
    const known = { in:new Set(categoriesFor('수입')), out:new Set(categoriesFor('지출')) };
    const isUnclassified = entry => !isCarryRow(entry) && (!entry.category || !known[entry.direction]?.has(entry.category));
    const carryOutRow = { id:'', direction:'carry-out', kind:'지출', category:CARRY_OUT, description:`${Number(year) + 1}년으로 이월`, amount:-(Number(data.summary?.carryForward) || 0), balance:0, date:'' };
    const allRows = [...data.entries, carryOutRow];
    const matches = entry => {
      if (filter.kind && shownKind(entry) !== filter.kind) return false;
      if (filter.category === UNCLASSIFIED && !isUnclassified(entry)) return false;
      if (filter.category && filter.category !== UNCLASSIFIED && shownCategory(entry) !== filter.category) return false;
      if (needle && !`${entry.description} ${shownCategory(entry)}`.toLocaleLowerCase('ko-KR').includes(needle)) return false;
      return true;
    };
    // 최근 거래가 위, 다만 전년도 이월금은 언제나 맨 위·차년도 이월금은 언제나 맨 아래.
    const rows = [...data.entries.filter(entry => entry.direction === 'opening' && matches(entry)),
      ...data.entries.filter(entry => entry.direction !== 'opening' && matches(entry)).slice().reverse(),
      ...(matches(carryOutRow) ? [carryOutRow] : [])];
    const manage = isManager();
    // 이월금 줄: 직전 연도 장부가 없을 때만(서버가 openingEditable 로 알려 줌) 금액·내역을 고친다. 삭제는 없다.
    const openingEditable = manage && data.openingEditable === true;
    const editable = entry => manage && entry.direction !== 'carry-out' && (entry.direction !== 'opening' || openingEditable);
    // 2026-12-19 회장 요청(2026-12-26 수입까지 확대): 거래마다 증빙(영수증·이체확인) 사진 — 🧾 버튼(장수)을 누르면 그 줄 아래에서 찍거나 골라 올린다.
    const receipts = manage ? (data.receipts || {}) : {};
    const receiptButton = entry => ['out', 'in'].includes(entry.direction) ? `<button type="button" class="cgma-acc-receipt-btn${(receipts[entry.id] || []).length ? ' has' : ''}" data-receipt-open="${esc(entry.id)}" aria-expanded="${receiptOpen === entry.id}" aria-label="증빙 ${(receipts[entry.id] || []).length}장">🧾${(receipts[entry.id] || []).length ? ` ${(receipts[entry.id] || []).length}` : ''}</button>` : '';
    const receiptRow = entry => {
      const list = receipts[entry.id] || [];
      const photos = list.map(r => `<figure><img class="cgma-acc-thumb" data-receipt-img="${esc(r.id)}" data-receipt-view="${esc(r.id)}" alt="증빙" title="눌러서 크게 보기" tabindex="0" role="button"><figcaption>${esc(String(r.uploadedAt || '').slice(5, 10).replace('-', '.'))}<button type="button" class="danger" data-receipt-delete="${esc(r.id)}">삭제</button></figcaption></figure>`).join('');
      return `<tr class="cgma-acc-receipts-row" data-row-mode="receipts"><td colspan="7"><div class="cgma-acc-receipts"><strong>🧾 ${esc(ledgerDate(entry.date))} ${esc(entry.description)} · ${num(entry.amount)}원</strong><div class="cgma-acc-receipt-list">${photos || '<p class="cgma-acc-receipt-empty">아직 증빙 이미지가 없습니다.</p>'}</div><div class="cgma-acc-receipt-actions"><label class="cgma-acc-proof-btn">📷 증빙 찍기<input type="file" accept="image/*" capture="environment" data-receipt-upload="${esc(entry.id)}" hidden></label><label class="cgma-acc-proof-btn">🖼 이미지 올리기<input type="file" accept="image/*" multiple data-receipt-upload="${esc(entry.id)}" hidden></label><button type="button" data-receipt-close>닫기</button></div></div></td></tr>`;
    };
    const actions = entry => !manage ? '' : entry.direction === 'carry-out' ? '<td></td>' : entry.direction === 'opening' ? (openingEditable ? `<td class="cgma-acc-row-actions"><button type="button" data-edit="${esc(entry.id)}">수정</button></td>` : '<td></td>') : `<td class="cgma-acc-row-actions">${receiptButton(entry)}<button type="button" data-edit="${esc(entry.id)}">수정</button><button type="button" class="danger" data-delete="${esc(entry.id)}">삭제</button></td>`;
    // 구분·항목은 버튼으로 바로 조회한다(건수 표시, 같은 항목을 다시 누르면 해제).
    const count = test => allRows.filter(entry => test(entry)).length;
    const chip = (attr, value, label, active, n) => `<button type="button" class="filter-chip" ${attr}="${esc(value)}" aria-pressed="${active}">${esc(label)}${n == null ? '' : `<small>${n}</small>`}</button>`;
    const kindOk = entry => !filter.kind || shownKind(entry) === filter.kind;
    const kindChips = [['', '전체'], ['수입', '수입'], ['지출', '지출']].map(([value, label]) => chip('data-filter-kind', value, label, filter.kind === value, count(entry => !value || shownKind(entry) === value))).join('');
    const unclassifiedCount = count(entry => kindOk(entry) && isUnclassified(entry));
    const categoryChips = [chip('data-filter-category', '', '전체', !filter.category, null), ...(unclassifiedCount || filter.category === UNCLASSIFIED ? [chip('data-filter-category', UNCLASSIFIED, UNCLASSIFIED, filter.category === UNCLASSIFIED, unclassifiedCount)] : []),
      ...ledgerCategories(filter.kind).map(name => chip('data-filter-category', name, name, filter.category === name, count(entry => kindOk(entry) && shownCategory(entry) === name)))].join('');
    const tools = `<div class="cgma-acc-filters"><div class="chip-row" role="group" aria-label="구분 조회"><span class="chip-label">구분</span>${kindChips}</div>${filter.kind || filter.category ? `<div class="chip-row" role="group" aria-label="항목 조회"><span class="chip-label">항목</span>${categoryChips}</div>` : ''}<div class="chip-row search"><input type="search" data-filter="q" placeholder="내역·항목 검색" value="${esc(filter.q)}" aria-label="검색"><span>${rows.length}건${rows.length ? ` · 합계 ${num(rows.reduce((sum, entry) => sum + (isCarryRow(entry) ? 0 : entry.amount), 0))}원` : ''}</span></div></div>`;
    const viewRow = entry => `<tr${isUnclassified(entry) ? ' data-unclassified="true"' : ''}${editable(entry) ? ` data-row-edit="${esc(entry.id)}" title="누르면 이 줄에서 바로 수정"` : ''}><td class="date">${isCarryRow(entry) ? '' : esc(ledgerDate(entry.date))}</td><td>${esc(shownKind(entry))}</td><td>${esc(shownCategory(entry) || UNCLASSIFIED)}</td><td class="desc">${esc(entry.description)}</td><td class="num ${entry.amount < 0 ? 'out' : 'in'}">${num(entry.amount)}</td><td class="num">${num(entry.balance)}</td>${actions(entry)}</tr>`;
    const editRow = entry => entry.direction === 'opening' ? openingEditorRow({ ...entry, ...editDraft }) : editorRow('cgmaAccEditForm', { ...entry, amount:Math.abs(entry.amount), ...editDraft }, 'edit');
    const body = rows.map(entry => (manage && editing?.id === entry.id ? editRow(entry) : viewRow(entry) + (manage && receiptOpen === entry.id ? receiptRow(entry) : ''))).join('') || `<tr><td colspan="${manage ? 7 : 6}" class="empty">조건에 맞는 내역이 없습니다.</td></tr>`;
    const addRow = manage ? editorRow('cgmaAccNewForm', newDraft, 'new') : '';
    const forms = manage ? '<form id="cgmaAccNewForm" hidden></form><form id="cgmaAccEditForm" hidden></form>' : '';
    const note = manage ? '맨 윗줄에 바로 입력하고 Enter(또는 ‘추가’)를 누르면 저장됩니다. 기존 거래는 줄을 누르면 그 자리에서 바로 고칠 수 있습니다(Esc 취소). 최근 거래가 위에 보입니다.' : '최근 거래가 위에 보입니다.';
    return `<div class="cgma-acc-main">${tools}${forms}<div class="cgma-acc-table"><table class="ledger${manage ? ' editable' : ''}"><thead><tr><th>일자</th><th>구분</th><th>항목</th><th>내역</th><th>금액</th><th>잔액</th>${manage ? '<th>관리</th>' : ''}</tr></thead><tbody>${addRow}${body}</tbody></table></div><p class="cgma-acc-note">${note}</p></div>`;
  }

  // ── 통장현황 ──
  function renderAccounts() {
    const manage = isManager();
    // 수정은 목록 줄에서 바로: 수정 중인 통장 줄은 입력칸으로 바뀌고(엔터 저장·Esc 취소), 아래 양식은 새 통장 추가 전용.
    const editRow = account => `<tr class="cgma-acc-editing" data-account-row="${esc(account.id)}"><th scope="row"><input form="cgmaAccAccountEditForm" name="purpose" required aria-label="용도" value="${esc(account.purpose)}"></th><td><input form="cgmaAccAccountEditForm" name="bank" required aria-label="은행" value="${esc(account.bank)}"></td><td><input form="cgmaAccAccountEditForm" name="number" aria-label="계좌번호" value="${esc(account.number)}"></td><td class="num"><input form="cgmaAccAccountEditForm" name="balance" inputmode="numeric" aria-label="잔액(원)" placeholder="비우면 확인필요" value="${account.balance == null ? '' : esc(account.balance)}"></td><td class="cgma-acc-row-actions"><button type="submit" form="cgmaAccAccountEditForm" class="primary">저장</button><button type="button" id="cgmaAccAccountCancel">취소</button></td></tr><tr class="cgma-acc-editing cgma-acc-r2"><td colspan="5"><input form="cgmaAccAccountEditForm" name="note" aria-label="비고" placeholder="비고" value="${esc(account.note)}"></td></tr>`;
    // 2026-12-12 회장 요청: 총무 화면의 통장현황은 통장마다 두 줄 — 윗줄 용도·은행·계좌번호·잔액, 아랫줄 비고·최종 통장사본·총회 공개·관리. 오른쪽 칸에 최종 사진(누르면 크게).
    const proofDate = proof => esc(String(proof.uploadedAt || '').slice(0, 10));
    const manageRows = account => {
      const proof = account.proof;
      const thumb = proof ? `<img class="cgma-acc-thumb" alt="${esc(account.purpose)} 최종 통장사본" data-proof-img="${esc(proof.id)}" data-proof-view="${esc(proof.id)}" title="눌러서 크게 보기" tabindex="0" role="button">` : `<span class="cgma-acc-thumb empty">사진 없음</span>`;
      const meta = proof ? `<span class="cgma-acc-proof-date">${proofDate(proof).slice(5).replace('-', '.')} 사진</span><label class="cgma-acc-proof-pub"><input type="checkbox" data-proof-publish="${esc(proof.id)}"${proof.published ? ' checked' : ''}> 총회 공개</label>` : '<span class="cgma-acc-proof-date">통장사본 없음</span>';
      const upload = `<label class="cgma-acc-proof-btn${proof ? ' has' : ''}">${proof ? '다시 찍기' : '📷 통장사본 찍기'}<input type="file" accept="image/*" capture="environment" data-proof-upload="${esc(account.id)}" hidden></label>`;
      const del = proof ? `<button type="button" class="danger" data-proof-delete="${esc(proof.id)}">통장사본 삭제</button>` : '';
      return `<tr class="cgma-acc-r1"><th scope="row">${esc(account.purpose)}</th><td>${esc(account.bank)}</td><td>${esc(account.number)}</td><td class="num">${account.balance == null ? '확인필요' : won(account.balance)}</td><td class="cgma-acc-proof-cell" rowspan="2">${thumb}</td></tr><tr class="cgma-acc-r2"><td colspan="4"><div class="cgma-acc-r2-line">${account.note ? `<span class="cgma-acc-note-text">${esc(account.note)}</span>` : ''}${meta}<button type="button" class="cgma-acc-more" data-acc-more aria-expanded="false">관리</button><span class="cgma-acc-r2-actions" hidden>${upload}${del}<button type="button" data-account-edit="${esc(account.id)}">수정</button></span></div></td></tr>`;
    };
    const rows = data.accounts.map(account => manage && editingAccount?.id === account.id ? editRow(account) : manage ? manageRows(account) : `<tr><th scope="row">${esc(account.purpose)}</th><td>${esc(account.bank)}</td><td>${esc(account.number)}</td><td class="num">${account.balance == null ? '확인필요' : won(account.balance)}</td><td>${esc(account.note)}</td></tr>`).join('') || `<tr><td colspan="5" class="empty">등록된 통장이 없습니다.</td></tr>`;
    // 총회 결산 보고용: 연도별 최신 통장사본(최종잔액이 보이게 찍은 사진)을 표 아래에 모아 보여 주고 인쇄에도 넣는다.
    const proofs = manage ? data.accounts.filter(account => account.proof) : [];
    // 이미 찍은 통장사본 전체(최신순): 눌러서 크게 보기. 최신 사진은 위 갤러리에도 있다.
    const history = manage ? (data.proofHistory || []) : [];
    const accName = id => data.accounts.find(a => a.id === id)?.purpose || '삭제된 통장';
    const historyBox = history.length ? `<details class="cgma-acc-proof-history"${history.length ? ' open' : ''}><summary>찍은 통장사본 모두 보기 <b>${history.length}장</b></summary><ul>${history.map(h => `<li><button type="button" data-proof-view="${esc(h.id)}">🖼 ${esc(accName(h.accountId))} · ${esc(String(h.uploadedAt || '').slice(0, 16).replace('T', ' '))}${h.published ? ' · 총회 공개' : ''}</button></li>`).join('')}</ul></details>` : '';
    const gallery = proofs.length ? `<section class="cgma-acc-proofs cgma-acc-print-only" aria-label="통장사본"><h3>${esc(year)}년 통장사본</h3><div class="grid">${proofs.map(account => `<figure><img alt="${esc(account.purpose)} 통장사본" data-proof-img="${esc(account.proof.id)}" data-proof-view="${esc(account.proof.id)}" title="눌러서 크게 보기" tabindex="0" role="button"><figcaption><strong>${esc(account.purpose)}</strong> ${esc(account.bank)} · 잔액 ${account.balance == null ? '확인필요' : won(account.balance)}<span>${esc(account.proof.uploadedAt.slice(0, 10))} 올림</span></figcaption></figure>`).join('')}</div></section>` : '';
    const form = manage ? `<form id="cgmaAccAccountEditForm" hidden></form><details class="cgma-acc-add"><summary>+ 통장 추가</summary><form id="cgmaAccAccountForm" class="cgma-acc-inline"><label>용도<input name="purpose" required></label><label>은행<input name="bank" required></label><label>계좌번호<input name="number"></label><label>잔액(원)<input name="balance" inputmode="numeric" placeholder="비우면 확인필요"></label><label class="grow">비고<input name="note"></label><div class="cgma-acc-buttons"><button type="submit" class="primary">추가</button></div></form></details>` : '';
    return `<div class="cgma-acc-table"><table${manage ? ' class="cgma-acc-accounts2"' : ''}><thead><tr><th>용도</th><th>은행</th><th>계좌번호</th><th>잔액</th>${manage ? '<th>최종 사진</th>' : '<th>비고</th>'}</tr></thead><tbody>${rows}</tbody></table></div>${gallery}${historyBox}${form}<p class="cgma-acc-note">${manage ? '통장 잔액은 은행 잔액을 확인해 직접 기재하고, 최종잔액이 보이게 통장을 찍어 올리면 총회 보고 자료로 함께 인쇄됩니다. ‘총회 공개’를 체크하면 총회 예산안의 결산 화면에도 보입니다(계좌번호가 보이면 가린 사진을 올려 주세요).' : '회원 화면에서는 계좌번호 뒤 4자리만 표시합니다.'}</p>`;
  }

  // ── 설정 ──
  // 총회 공개 선택지: 지난·올해는 예산과 결산을 따로, 다음 해는 예산만(값 'YYYY'는 결산 또는 다음 해 예산, 'YYYY-budget'은 예산만).
  function publicOptions(years, selected) {
    const thisYear = Number(today().slice(0, 4));
    const list = [...new Set([...years, ...selected.map(v => v.slice(0, 4))])].sort();
    return list.flatMap(y => Number(y) > thisYear ? [[y, `${y}년 예산`]] : [[`${y}-budget`, `${y}년 예산`], [y, `${y}년 결산`]]);
  }
  function renderSettings() {
    const settings = data.settings || {};
    // 새 연도는 올해·다음 해 중 아직 없는 연도만 시작할 수 있다.
    const thisYear = Number(today().slice(0, 4));
    const startable = [thisYear, thisYear + 1].map(String).filter(y => !data.years.includes(y));
    return `<section class="cgma-acc-block"><h3>원본 문서 링크</h3>
      <form id="cgmaAccSettingsForm" class="cgma-acc-inline"><label class="grow">구글 문서·시트 주소<input name="sourceUrl" type="url" value="${esc(settings.sourceUrl)}" placeholder="https://docs.google.com/spreadsheets/d/…"></label><label class="check"><input type="checkbox" name="sourceVisibleToMembers"${settings.sourceVisibleToMembers ? ' checked' : ''}> 정회원 화면에도 표시</label>
        <label class="check"><input type="checkbox" name="syncWithSource"${settings.syncWithSource ? ' checked' : ''}> 원본 시트와 동기화(양쪽에서 수정)</label>
        <label${settings.syncWithSource ? ' hidden' : ''}>처음 연결할 때 기준<select name="syncPrefer"><option value="sheet">시트 내용으로 웹을 맞춤</option><option value="web">웹 내용을 시트에 씀</option></select></label>
        <button type="submit" class="primary">저장</button></form>
      <p class="cgma-acc-note">상단의 ‘원본 문서 ↗’ 버튼으로 열립니다. 원본 문서에는 계좌번호·회원 이름이 그대로 있으니 정회원 표시는 신중히 정해 주세요.</p>
      <p class="cgma-acc-note">동기화를 켜면 시트(세부내역·예결산 연도 탭)에서 고친 내용은 이 화면을 열 때 반영되고, 여기서 고친 내용은 시트의 같은 자리에 바로 기록됩니다. 잔액·집행액·합계는 시트 수식 그대로 둡니다.</p></section>
      <section class="cgma-acc-block"><h3>총회 자료 공개</h3>
      <form id="cgmaAccPublicForm" class="cgma-acc-inline">${publicOptions(data.years, settings.publicYears || []).map(([value, label]) => `<label class="check"><input type="checkbox" name="publicYears" value="${esc(value)}"${(settings.publicYears || []).includes(value) ? ' checked' : ''}> ${esc(label)}</label>`).join('')}<button type="submit" class="primary">공개 설정 저장</button></form>
      <p class="cgma-acc-note">체크한 연도는 정기총회 ‘예산안’ 탭에 항목별 예산·결산 합계만 표시됩니다(거래내역·이름·계좌번호는 공개하지 않음). 다음 연도 예산은 ‘새 연도 시작’으로 만든 뒤 예산 대비 집행 탭에서 금액을 고치세요.</p></section>
      <section class="cgma-acc-block"><h3>새 연도 시작</h3>
      ${startable.length ? `<form id="cgmaAccStartForm" class="cgma-acc-inline"><label>연도<select name="year">${startable.map(y => `<option value="${y}">${y}년</option>`).join('')}</select></label><button type="submit">시작</button></form>` : `<p class="cgma-acc-note">올해(${thisYear})와 다음 해(${thisYear + 1}) 장부가 모두 있습니다.</p>`}
      <p class="cgma-acc-note">직전 연도 예산 항목을 복사하고, 직전 연도 잔액을 전년도 이월금으로 넣습니다.</p></section>`;
  }

  async function renderAudit() {
    const panel = $('#cgmaAccPanel');
    panel.innerHTML = '<p class="cgma-acc-note">변경이력을 불러오는 중입니다.</p>';
    try {
      const { items } = await request('/audit');
      if (tab !== 'audit') return;
      panel.innerHTML = `<div class="cgma-acc-table"><table><thead><tr><th>일시</th><th>작업</th><th>담당</th><th>내용</th></tr></thead><tbody>${items.map(item => { let detail = ''; try { const d = JSON.parse(item.detail); detail = d.description || d.after?.description || d.removed?.description || d.name || d.after?.name || d.removed?.name || (d.year ? `${d.year}년` : ''); } catch {} return `<tr><td>${esc(new Date(item.created_at).toLocaleString('ko-KR'))}</td><td>${esc(ACTION_LABEL[item.action] || item.action)}</td><td>${esc(item.actor)}</td><td class="desc">${esc(detail)}</td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">변경이력이 없습니다.</td></tr>'}</tbody></table></div><p class="cgma-acc-note">삭제·수정 전 내용은 이력에 남아 있어 필요하면 되살릴 수 있습니다.</p>`;
    } catch (error) { panel.innerHTML = `<p class="cgma-acc-note">${esc(error.message)}</p>`; }
  }

  function renderPanel() {
    root.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.tab === tab)));
    if (tab === 'audit') return renderAudit();
    const view = { ledger:renderLedger, accounts:renderAccounts, settings:renderSettings }[tab] || renderBudget;
    $('#cgmaAccPanel').innerHTML = view();
    if (tab === 'accounts' || (tab === 'ledger' && receiptOpen)) loadProofImages();
  }

  // 2026-12-20 회장 요청: 연도 탭 [2026년][2027년] — 오래된 해부터 왼쪽. 점검용 2000년은 총무에게만(또는 ?year=2000 으로 연 경우).
  function yearTabList() {
    return [...new Set(data?.years || [])].filter(y => y !== CANARY_YEAR || isManager() || y === year).sort((a, b) => a.localeCompare(b));
  }
  function renderYearTabs() {
    const box = $('#cgmaAccYears'); if (!box) return;
    box.innerHTML = yearTabList().map(y => `<button type="button" role="tab" data-acc-year="${esc(y)}" aria-selected="${y === year}">${esc(y)}년</button>`).join('');
    box.hidden = !box.children.length;
  }
  async function refresh(silent = false) {
    const loading = $('#cgmaAccLoading'), section = root.querySelector('.cgma-acc');
    if (!silent) { state('불러오는 중'); message(''); if (loading) loading.hidden = false; section?.setAttribute('aria-busy','true'); }
    try {
      data = await request();
      year = data.year;
      // 2026-12-19 회장 요청: 연도별 수입·지출 첫 화면은 누구나 총괄표.
      if (!tab) tab = TABS.some(([key]) => key === requestedTab) ? requestedTab : 'budget';
      if (!isManager() && ['audit', 'settings'].includes(tab)) tab = 'budget';
      if (editing) editing = data.entries.find(entry => entry.id === editing.id) || null;
      if (!editing) editDraft = {};
      $('#cgmaAccYear').innerHTML = data.years.map(y => `<option value="${esc(y)}"${y === year ? ' selected' : ''}>${esc(y)}년</option>`).join('');
      renderYearTabs();
      // 2026-12-09 회장 요청: 역할 표시는 페이지 제목 옆 괄호로 — "수입·지출 관리 (총무 관리)".
      { const roleText = isManager() ? '총무 관리' : '회원 열람'; const title = document.getElementById('pageTitle');
        if (title) { let tag = title.querySelector('.cgma-acc-role'); if (!tag) { tag = document.createElement('span'); tag.className = 'cgma-acc-role'; title.append(' ', tag); } tag.textContent = `(${roleText})`; }
        else { const fallback = $('#cgmaAccRoleInline'); if (fallback) fallback.textContent = `(${roleText})`; } }
      const source = $('#cgmaAccSource');
      source.hidden = !data.sourceUrl; if (data.sourceUrl) source.href = data.sourceUrl;
      root.querySelectorAll('[data-manager-only]').forEach(el => { el.hidden = !isManager(); });
      renderEmpty(); renderCards(); renderPanel();
      if (!silent) message('');
      state('운영');
    } catch (error) {
      message(error.status === 401 ? '로그인이 필요합니다.' : error.code === 'CGMA_ACCOUNTING_MEMBER_REQUIRED' ? '청계면상인회 정회원 계정으로 로그인해야 볼 수 있습니다.' : error.message, true);
      state('확인 필요');
      root.dispatchEvent(new CustomEvent('cgma-accounting-error', { detail:{ status:error.status, code:error.code } }));
    } finally { if (loading) loading.hidden = true; section?.removeAttribute('aria-busy'); }
  }

  function saveEntry(form, target) {
    const f = form.elements;
    const payload = { date:f.date.value, kind:f.kind.value, category:f.category.value, description:f.description.value.trim(), amount:digits(f.amount.value) };
    // '+ 새 항목 추가'를 골랐으면 그 이름으로 예산 항목(예산액 0원)을 먼저 등록하고 거래에 쓴다. 원본 시트 예결산 탭에도 줄이 추가된다.
    const newName = payload.category === NEW_CATEGORY ? String(f.newCategory?.value || '').trim() : '';
    if (payload.category === NEW_CATEGORY && !newName) { message('새 항목명을 입력해 주세요.', true); f.newCategory?.focus(); return; }
    if (newName) payload.category = newName;
    if (!payload.date || !payload.description || !payload.amount) { message('일자·내역·금액을 입력해 주세요.', true); (!payload.description ? f.description : !payload.amount ? f.amount : f.date)?.focus(); return; }
    return act('저장', async () => {
      if (newName && !categoriesFor(payload.kind).includes(newName)) await request('/budget', { method:'POST', body:JSON.stringify({ direction:payload.kind === '수입' ? 'in' : 'out', name:newName, basis:'', budget:0 }) });
      const saved = target ? await request(`/entries/${target.id}`, { method:'PUT', body:JSON.stringify({ ...payload, version:target.version }) })
        : await request('/entries', { method:'POST', body:JSON.stringify(payload) });
      if (target) { editing = null; editDraft = {}; }
      // 연속 입력: 일자·구분·항목은 그대로 두고 내역·금액만 비운다.
      else newDraft = { date:payload.date, kind:payload.kind, category:payload.category };
      // 회계연도 12월 1일 ~ 다음 해 11월 30일: 12월 거래는 다음 해 장부로 들어간다.
      if (saved?.routed) return `${saved.year}년 장부에 넣었습니다(${fiscalPeriod(saved.year)}).`;
      return target ? (target.direction === 'opening' ? '전년도 이월금을 수정했습니다.' : '거래를 수정했습니다.') : `추가했습니다${payload.category ? '' : ' (미분류)'}. 다음 거래를 이어서 입력하세요.`;
    }).then(() => { if (!target && tab === 'ledger') root.querySelector('[data-row-mode="new"] input[name="description"]')?.focus(); });
  }
  function startEdit(id) {
    editing = data.entries.find(item => item.id === id) || null; editDraft = {};
    renderPanel();
    const input = root.querySelector('[data-row-mode="edit"] input[name="description"]');
    input?.focus(); input?.scrollIntoView({ behavior:'smooth', block:'nearest' });
  }
  const budgetLine = id => (data.budgetItems || []).find(item => item.id === id);
  const submitters = {
    cgmaAccNewForm(form) { return saveEntry(form, null); },
    cgmaAccEditForm(form) { return saveEntry(form, editing); },
    cgmaAccBudgetForm(form) { const f = form.elements; return act('예산 추가', () => request('/budget', { method:'POST', body:JSON.stringify({ direction:f.direction.value, name:f.name.value, basis:f.basis.value, budget:digits(f.budget.value) }) }), '예산 항목을 추가했습니다.'); },
    cgmaAccAccountEditForm(form) {
      const target = editingAccount; if (!target) return;
      const v = name => form.elements[name]?.value ?? '';
      const payload = { purpose:v('purpose'), bank:v('bank'), number:v('number'), balance:v('balance').trim() === '' ? '' : digits(v('balance')), note:v('note') };
      return act('통장 저장', async () => { await request(`/accounts/${target.id}`, { method:'PUT', body:JSON.stringify({ ...payload, version:target.version }) }); editingAccount = null; }, '통장현황을 수정했습니다.');
    },
    cgmaAccAccountForm(form) {
      const f = form.elements, target = null;
      const payload = { purpose:f.purpose.value, bank:f.bank.value, number:f.number.value, balance:f.balance.value.trim() === '' ? '' : digits(f.balance.value), note:f.note.value };
      return act('통장 저장', async () => { if (target) await request(`/accounts/${target.id}`, { method:'PUT', body:JSON.stringify({ ...payload, version:target.version }) }); else await request('/accounts', { method:'POST', body:JSON.stringify(payload) }); editingAccount = null; }, '통장현황을 저장했습니다.');
    },
    cgmaAccSettingsForm(form) { const f = form.elements; return act('설정 저장', () => request('/settings', { method:'PUT', body:JSON.stringify({ sourceUrl:f.sourceUrl.value, sourceVisibleToMembers:f.sourceVisibleToMembers.checked, syncWithSource:f.syncWithSource.checked, syncPrefer:f.syncPrefer?.value || 'sheet' }) }), f.syncWithSource.checked ? '원본 시트와 동기화를 켰습니다. 화면을 새로 불러옵니다.' : '원본 문서 설정을 저장했습니다.'); },
    cgmaAccPublicForm(form) {
      const publicYears = [...form.querySelectorAll('input[name="publicYears"]:checked')].map(input => input.value);
      const s = data.settings || {};
      return act('공개 설정 저장', () => request('/settings', { method:'PUT', body:JSON.stringify({ sourceUrl:s.sourceUrl || '', sourceVisibleToMembers:Boolean(s.sourceVisibleToMembers), publicYears }) }), publicYears.length ? `${publicYears.map(v => v.endsWith('-budget') ? `${v.slice(0, 4)}년 예산` : `${v}년`).join('·')} 자료를 총회 예산안 탭에 공개했습니다.` : '총회 공개를 모두 해제했습니다.');
    },
    cgmaAccStartForm(form) { const target = digits(form.elements.year.value); return act('새 연도 시작', async () => { await request('/years', { method:'POST', body:JSON.stringify({ year:target }) }); year = target; tab = 'budget'; }, `${target}년 장부를 시작했습니다.`); },
    cgmaAccImportForm(form) { const sheetUrl = form.elements.sheetUrl.value.trim(); return act('가져오기', async () => { const r = await request('/import', { method:'POST', body:JSON.stringify({ year, sheetUrl }) }); return `거래 ${r.entries}건, 예산 ${r.budgetItems}줄을 가져왔습니다. 잔액 ${won(r.balance)}`; }); },
  };

  renderShell();
  $('#cgmaAccRefresh').addEventListener('click', () => refresh(false));
  $('#cgmaAccPrint').addEventListener('click', () => window.print());
  $('#cgmaAccYear').addEventListener('change', event => { year = event.target.value; editing = null; editDraft = {}; newDraft = {}; editingBudget = ''; refresh(false); });
  $('#cgmaAccYears').addEventListener('click', event => {
    const button = event.target.closest?.('[data-acc-year]'); if (!button || busy) return;
    const select = $('#cgmaAccYear'), picked = button.dataset.accYear;
    if (picked === year) return;
    // 연도를 바꾸면 그 해 총괄표부터(회장 요청: 연도별 첫 화면은 총괄표).
    tab = 'budget';
    select.value = picked; select.dispatchEvent(new Event('change'));
  });
  root.addEventListener('click', event => { const button = event.target.closest?.('button'); if (button) { lastButton = button; lastButtonAt = Date.now(); } }, true);
  root.addEventListener('submit', event => { if (event.submitter) { lastButton = event.submitter; lastButtonAt = Date.now(); } }, true);
  root.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target;
    if (form.dataset.budgetForm) {
      const item = budgetLine(form.dataset.budgetForm); const f = form.elements;
      if (!item) return;
      return act('예산 저장', async () => { await request(`/budget/${item.id}`, { method:'PUT', body:JSON.stringify({ name:f.name.value, basis:f.basis.value, budget:digits(f.budget.value), version:item.version }) }); editingBudget = ''; }, `${f.name.value} 예산을 수정했습니다.`);
    }
    return submitters[form.id]?.(form);
  });
  root.addEventListener('click', event => {
    const jump = event.target.closest('[data-jump="unclassified"]');
    if (jump) { tab = 'ledger'; filter = { kind:'', category:UNCLASSIFIED, q:'' }; return renderPanel(); }
    const view = event.target.closest('[data-proof-view]');
    if (view) { event.preventDefault(); return openProofViewer(view.dataset.proofView); }
    const receiptView = event.target.closest('[data-receipt-view]');
    if (receiptView) { event.preventDefault(); return openProofViewer(receiptView.dataset.receiptView, 'receipt'); }
    const t = event.target.closest('button');
    if (!t) {
      // 목록 줄을 한 번 누르면 그 자리에서 바로 수정(입력칸·링크·수정 중인 줄은 제외).
      if (!isManager() || event.target.closest('input,select,textarea,a,label,[data-row-mode]')) return;
      const row = event.target.closest('tr[data-row-edit]');
      if (row && root.contains(row) && editing?.id !== row.dataset.rowEdit) startEdit(row.dataset.rowEdit);
      return;
    }
    if (!root.contains(t)) return;
    if (t.dataset.tab) { tab = t.dataset.tab; return renderPanel(); }
    if (t.dataset.filterKind != null) { filter.kind = t.dataset.filterKind; if (!filter.kind) filter.category = ''; if (filter.category && filter.category !== UNCLASSIFIED && filter.kind && !ledgerCategories(filter.kind).includes(filter.category)) filter.category = ''; return renderPanel(); }
    if (t.dataset.filterCategory != null) { filter.category = filter.category === t.dataset.filterCategory ? '' : t.dataset.filterCategory; return renderPanel(); }
    if (t.dataset.jumpCategory != null) { tab = 'ledger'; filter = { kind:t.dataset.jumpKind || '', category:t.dataset.jumpCategory, q:'' }; return renderPanel(); }
    if (t.dataset.receiptOpen) { receiptOpen = receiptOpen === t.dataset.receiptOpen ? '' : t.dataset.receiptOpen; if (receiptOpen) { editing = null; editDraft = {}; } return renderPanel(); }
    if (t.dataset.receiptClose != null) { receiptOpen = ''; return renderPanel(); }
    if (t.dataset.receiptDelete) {
      if (!confirmTwice(`receipt:${t.dataset.receiptDelete}`, t)) return;
      return act('증빙 삭제', () => request(`/receipts/${t.dataset.receiptDelete}`, { method:'DELETE' }), '증빙을 삭제했습니다.');
    }
    if (t.dataset.edit) return startEdit(t.dataset.edit);
    if (t.id === 'cgmaAccCancel') { editing = null; editDraft = {}; return renderPanel(); }
    if (t.dataset.delete) {
      const entry = data.entries.find(item => item.id === t.dataset.delete);
      if (!entry || !confirmTwice(`entry:${entry.id}`, t)) return;
      return act('삭제', async () => { await request(`/entries/${entry.id}`, { method:'DELETE', body:JSON.stringify({ version:entry.version }) }); if (editing?.id === entry.id) { editing = null; editDraft = {}; } }, `${entry.description} 거래를 삭제했습니다.`);
    }
    if (t.dataset.budgetEdit) { editingBudget = editingBudget === t.dataset.budgetEdit ? '' : t.dataset.budgetEdit; renderPanel(); root.querySelector(`[data-budget-form="${CSS.escape(t.dataset.budgetEdit)}"] input`)?.focus(); return; }
    if (t.dataset.budgetCancel) { editingBudget = ''; return renderPanel(); }
    if (t.dataset.budgetDelete) {
      const item = budgetLine(t.dataset.budgetDelete);
      if (!item || !confirmTwice(`budget:${item.id}`, t)) return;
      return act('예산 삭제', async () => { await request(`/budget/${item.id}`, { method:'DELETE', body:JSON.stringify({ version:item.version }) }); editingBudget = ''; }, `${item.name} 예산줄을 삭제했습니다.`);
    }
    if (t.dataset.proofDelete) {
      if (!confirmTwice(`proof:${t.dataset.proofDelete}`, t)) return;
      return act('통장사본 삭제', () => request(`/proofs/${t.dataset.proofDelete}`, { method:'DELETE' }), '통장사본만 삭제했습니다. 통장은 그대로 있습니다.');
    }
    if (t.dataset.accountEdit) { editingAccount = data.accounts.find(a => a.id === t.dataset.accountEdit) || null; const r = renderPanel(); root.querySelector('[data-account-row] input')?.focus(); return r; }
    if (t.id === 'cgmaAccAccountCancel') { editingAccount = null; return renderPanel(); }
  });
  // 통장사본·증빙: 2026-12-28 회장 요청 — 글자가 읽히는 가장 작은 크기로(긴 변 1400px, 목표 350KB 이하) 줄여 올린다.
  async function shrinkImage(file) {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return file;
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close?.();
    let blob = null;
    for (const quality of [0.7, 0.55, 0.45]) { blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality)) || blob; if (blob && blob.size <= 350_000) break; }
    return blob || file;
  }
  // 누른 버튼에 「업로드하는 중…」을 보인다(아래쪽 안내와 함께).
  function markUploading(input) {
    const label = input.closest('label'); if (!label) return;
    label.classList.add('is-saving'); label.setAttribute('aria-busy', 'true'); input.disabled = true;
    for (const node of label.childNodes) if (node.nodeType === 3) node.nodeValue = '⏳ 업로드하는 중…';
  }
  // 올린 뒤 장부 전체를 다시 불러오지 않고 방금 사진만 화면에 넣는다(시트 확인까지 기다리던 시간을 없앤다).
  function paintUploaded(kind, uploaded) {
    renderPanel();
    for (const { id, blob } of uploaded) { const url = URL.createObjectURL(blob); root.querySelectorAll(`img[data-${kind}-img="${CSS.escape(id)}"]`).forEach(img => { img.src = url; }); }
    return { painted:true };
  }
  async function uploadProof(accountId, file) {
    const blob = await shrinkImage(file);
    const token = await getToken();
    if (!token) throw Object.assign(new Error('로그인이 필요합니다.'), { status:401 });
    const response = await fetch(`${API}/accounts/${encodeURIComponent(accountId)}/proof?year=${encodeURIComponent(year)}`, { method:'POST', headers:{ authorization:`Bearer ${token}`, 'content-type':blob.type || 'image/jpeg' }, body:blob });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `사진 올리기 실패 (${response.status})`);
    return { id:body.id, uploadedAt:body.uploadedAt, blob };
  }
  async function uploadReceipt(entryId, file) {
    const blob = await shrinkImage(file);
    const token = await getToken();
    if (!token) throw Object.assign(new Error('로그인이 필요합니다.'), { status:401 });
    const response = await fetch(`${API}/entries/${encodeURIComponent(entryId)}/receipts?year=${encodeURIComponent(year)}`, { method:'POST', headers:{ authorization:`Bearer ${token}`, 'content-type':blob.type || 'image/jpeg' }, body:blob });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `증빙 올리기 실패 (${response.status})`);
    return { id:body.id, uploadedAt:body.uploadedAt, blob };
  }
  // 통장사본 크게 보기: 목록의 [보기] 또는 사진을 누르면 화면 가득 보여 준다(닫기·Esc·바깥 누르기).
  async function proofObjectUrl(id, kind = 'proof') {
    const loaded = root.querySelector(`img[data-${kind}-img="${CSS.escape(id)}"][src]`);
    if (loaded) return loaded.src;
    const token = await getToken().catch(() => '');
    const response = await fetch(`${API}/${kind === 'receipt' ? 'receipts' : 'proofs'}/${encodeURIComponent(id)}`, { headers:{ authorization:`Bearer ${token}` }, cache:'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return URL.createObjectURL(await response.blob());
  }
  async function openProofViewer(id, kind = 'proof') {
    const hist = kind === 'receipt' ? null : (data?.proofHistory || []).find(h => h.id === id);
    const account = kind === 'receipt' ? null : ((data?.accounts || []).find(a => a.proof?.id === id) || (data?.accounts || []).find(a => a.id === hist?.accountId));
    const receiptEntryId = kind === 'receipt' ? Object.keys(data?.receipts || {}).find(key => (data.receipts[key] || []).some(r => r.id === id)) : '';
    const receiptEntry = receiptEntryId ? (data?.entries || []).find(e => e.id === receiptEntryId) : null;
    const title = kind === 'receipt' ? (receiptEntry ? `증빙 · ${ledgerDate(receiptEntry.date)} ${receiptEntry.description}` : '증빙') : account ? `${account.purpose} · ${account.bank} 통장사본` : '통장사본';
    const box = document.createElement('div');
    box.className = 'cgma-acc-viewer'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    box.innerHTML = `<div class="cgma-acc-viewer-bar"><strong>${esc(title)}</strong><span>${(hist?.uploadedAt || account?.proof?.uploadedAt) ? esc(String(hist?.uploadedAt || account.proof.uploadedAt).slice(0, 10)) + ' 올림' : ''}</span><a class="cgma-acc-viewer-open" target="_blank" rel="noopener" hidden>새 창</a><button type="button" class="cgma-acc-viewer-close" aria-label="닫기">✕ 닫기</button></div><div class="cgma-acc-viewer-body"><p>사진을 불러오는 중…</p></div>`;
    const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = event => { if (event.key === 'Escape') close(); };
    box.addEventListener('click', event => { if (event.target === box || event.target.closest('.cgma-acc-viewer-close')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.append(box);
    box.querySelector('.cgma-acc-viewer-close').focus();
    try {
      const url = await proofObjectUrl(id, kind);
      const img = document.createElement('img'); img.src = url; img.alt = title;
      box.querySelector('.cgma-acc-viewer-body').replaceChildren(img);
      const open = box.querySelector('.cgma-acc-viewer-open'); open.href = url; open.hidden = false;
    } catch { box.querySelector('.cgma-acc-viewer-body').innerHTML = '<p>사진을 불러오지 못했습니다. 다시 로그인한 뒤 시도해 주세요.</p>'; }
  }
  // 통장현황 아랫줄 [관리]: 다시 찍기·사진 삭제·수정·삭제를 펼친다(평소엔 두 줄 유지).
  root.addEventListener('click', event => { const more = event.target.closest?.('[data-acc-more]'); if (!more) return; const box = more.nextElementSibling; const open = box.hidden; box.hidden = !open; more.setAttribute('aria-expanded', String(open)); more.textContent = open ? '닫기' : '관리'; });
  root.addEventListener('keydown', event => { const v = event.target.closest?.('img[data-proof-view],img[data-receipt-view]'); if (v && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); v.dataset.receiptView ? openProofViewer(v.dataset.receiptView, 'receipt') : openProofViewer(v.dataset.proofView); } });
  async function loadProofImages() {
    await null; // 방금 올린 사진(이미 화면에 넣은 것)은 다시 받지 않는다.
    const images = [...root.querySelectorAll('img[data-proof-img]:not([src]),img[data-receipt-img]:not([src])')];
    if (!images.length) return;
    const token = await getToken().catch(() => '');
    await Promise.all(images.map(async img => {
      try {
        const path = img.dataset.receiptImg ? `receipts/${encodeURIComponent(img.dataset.receiptImg)}` : `proofs/${encodeURIComponent(img.dataset.proofImg)}`;
        const response = await fetch(`${API}/${path}`, { headers:{ authorization:`Bearer ${token}` }, cache:'no-store' });
        if (response.ok) { const blob = await response.blob(); if (!img.getAttribute('src')) img.src = URL.createObjectURL(blob); }
      } catch {}
    }));
  }
  root.addEventListener('change', event => {
    const publishInput = event.target.closest?.('[data-proof-publish]');
    if (publishInput) {
      const on = publishInput.checked;
      return act('총회 공개', () => request(`/proofs/${publishInput.dataset.proofPublish}/publish`, { method:'PUT', body:JSON.stringify({ published:on }) }), on ? '총회 예산안 결산 화면에 공개했습니다. (설정 → 총회 자료 공개에서 해당 연도가 체크되어 있어야 보입니다)' : '총회 공개를 해제했습니다.');
    }
    const receiptInput = event.target.closest?.('[data-receipt-upload]');
    if (receiptInput) {
      const files = [...(receiptInput.files || [])]; if (!files.length) return;
      const entryId = receiptInput.dataset.receiptUpload; receiptOpen = entryId;
      markUploading(receiptInput);
      return act('증빙 업로드', async () => {
        const uploaded = [];
        try {
          for (const [i, file] of files.entries()) { if (files.length > 1) saveToast(`증빙 업로드하는 중입니다… (${i + 1}/${files.length})`, 'busy'); uploaded.push(await uploadReceipt(entryId, file)); }
        } catch (error) { await refresh(true); throw uploaded.length ? new Error(`${uploaded.length}장은 올렸고 나머지는 올리지 못했습니다. ${error.message}`) : error; }
        (data.receipts ||= {})[entryId] = [...(data.receipts[entryId] || []), ...uploaded.map(({ id, uploadedAt }) => ({ id, uploadedAt }))];
        return paintUploaded('receipt', uploaded);
      }, `증빙 ${files.length}장을 올렸습니다.`);
    }
    const proofInput = event.target.closest?.('[data-proof-upload]');
    if (proofInput) {
      const file = proofInput.files?.[0]; if (!file) return;
      const accountId = proofInput.dataset.proofUpload; markUploading(proofInput);
      return act('통장사본 업로드', async () => {
        let up; try { up = await uploadProof(accountId, file); } catch (error) { renderPanel(); throw error; }
        const account = data.accounts.find(a => a.id === accountId);
        if (account) account.proof = { id:up.id, uploadedAt:up.uploadedAt, published:false };
        (data.proofHistory ||= []).unshift({ id:up.id, accountId, uploadedAt:up.uploadedAt, published:false });
        return paintUploaded('proof', [up]);
      }, '통장사본을 올렸습니다. 아래에서 최종잔액이 잘 보이는지 확인해 주세요.');
    }

    const key = event.target.dataset?.filter;
    if (key && key !== 'q') { filter[key] = event.target.value; return renderPanel(); }
    const form = event.target.form;
    if (form && (form.id === 'cgmaAccNewForm' || form.id === 'cgmaAccEditForm')) {
      if (event.target.name === 'kind') form.elements.category.innerHTML = categoryOptions(event.target.value, '');
      if (event.target.name === 'kind' || event.target.name === 'category') {
        const input = form.elements.newCategory, adding = form.elements.category.value === NEW_CATEGORY;
        if (input) { input.hidden = !adding; if (adding) input.focus(); }
      }
      keepDraft(form);
    }
  });
  // 표 안 입력줄 값 보관(검색어 입력 등으로 표를 다시 그려도 유지).
  function keepDraft(form) {
    const f = form.elements;
    const values = { date:f.date.value, kind:f.kind.value, category:f.category.value, newCategory:f.newCategory?.value || '', description:f.description.value, amount:f.amount.value };
    if (form.id === 'cgmaAccNewForm') newDraft = values; else editDraft = values;
  }
  root.addEventListener('input', event => { const owner = event.target.form; if (owner && (owner.id === 'cgmaAccNewForm' || owner.id === 'cgmaAccEditForm')) return keepDraft(owner); if (event.target.dataset?.filter === 'q') { filter.q = event.target.value || ''; const pos = event.target.selectionStart; renderPanel(); const input = root.querySelector('[data-filter="q"]'); input?.focus(); input?.setSelectionRange(pos, pos); } });
  root.addEventListener('keydown', event => { if (event.key === 'Escape' && editingAccount && event.target.closest?.('[data-account-row]')) { editingAccount = null; renderPanel(); return; } if (event.key === 'Escape' && editing && event.target.closest?.('[data-row-mode="edit"]')) { editing = null; editDraft = {}; renderPanel(); return; } if ((event.key === 'Enter' || event.key === ' ') && event.target.dataset?.jump) { event.preventDefault(); event.target.click(); } });
  await refresh(false);
  return { refresh };
}
