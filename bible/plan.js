import { DEFAULT_TIMEZONE, localDate, missedReadings, progressSummary, readingsForDate, monthTable, safeTimezone } from '/bible/reading-plan.js';

const API = '/bible/api/bible';
const STORE_KEY = 'ekodi.bible.plan.v1';
const TIMEZONES = ['Asia/Seoul', 'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Manila', 'Asia/Ho_Chi_Minh', 'Asia/Jakarta', 'Asia/Kathmandu', 'Asia/Kolkata', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney'];
const $ = id => document.getElementById(id);

function readStore() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch { return {}; }
}
function writeStore(next) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); return true; } catch { return false; }
}

const store = readStore();
const state = {
  plan: null,
  mode: store.mode === 'two-year' ? 'two-year' : 'one-year',
  startYear: Number(store.startYear) || new Date().getFullYear(),
  tz: safeTimezone(store.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIMEZONE),
  done: new Set(Array.isArray(store.done) ? store.done : []),
  font: Math.min(1.5, Math.max(0.9, Number(store.font) || 1)),
  theme: store.theme === 'dark' ? 'dark' : (store.theme === 'light' ? 'light' : ''),
  view: null,
};

function persist() {
  writeStore({ mode: state.mode, startYear: state.startYear, tz: state.tz, done: [...state.done], font: state.font, theme: state.theme });
}
function options() { return { mode: state.mode, startYear: state.startYear }; }
function today() { return localDate(state.tz); }

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v; else if (v !== undefined && v !== null) node.setAttribute(k, v);
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

function applyView() {
  document.documentElement.style.setProperty('--plan-font-scale', String(state.font));
  if (state.theme) document.documentElement.dataset.theme = state.theme; else delete document.documentElement.dataset.theme;
  $('themeToggle').setAttribute('aria-pressed', state.theme === 'dark' ? 'true' : 'false');
  $('themeToggle').textContent = state.theme === 'dark' ? '밝게' : '어둡게';
}

function formatKoDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const weekday = ['일', '월', '화', '수', '목', '금', '토'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${y}년 ${m}월 ${d}일 (${weekday})`;
}

function renderToday() {
  const date = today();
  const day = readingsForDate(state.plan, date, options());
  const meta = [formatKoDate(date), state.tz];
  if (day.dayNumber) meta.push(`${day.dayNumber}일째`);
  if (day.planYear) meta.push(`2년 통독 ${day.planYear}년차`);
  $('todayMeta').textContent = meta.join(' · ');
  $('todayNote').hidden = !day.catchUp;
  $('todayNote').textContent = day.note || '';
  const list = $('todayList');
  list.replaceChildren();
  for (const reading of day.readings) list.append(readingItem(date, reading, true));
}

function readingItem(date, reading, large) {
  const key = `${date}|${reading.column}`;
  const li = el('li', { class: large ? 'plan-reading' : 'plan-reading compact' });
  const label = el('label', { class: 'plan-check' });
  const box = el('input', { type: 'checkbox', 'aria-label': `${reading.label} 읽음` });
  box.checked = state.done.has(key);
  box.addEventListener('change', () => {
    if (box.checked) state.done.add(key); else state.done.delete(key);
    persist();
    renderProgress();
    renderMonth();
  });
  label.append(box, el('span', { class: 'plan-col' }, reading.columnKo), el('strong', {}, reading.label));
  const open = el('button', { type: 'button', class: 'plan-read' }, '본문 읽기');
  open.addEventListener('click', () => openReading(reading));
  li.append(label, open);
  return li;
}

async function fetchSegment(seg) {
  const params = new URLSearchParams({ provider: 'KRV1961', book: seg.book, chapter: String(seg.chapter) });
  if (seg.verseStart) {
    params.set('verseStart', String(seg.verseStart));
    params.set('verseEnd', String(seg.verseEnd || 999));
  }
  const response = await fetch(`${API}/passage?${params}`, { headers: { accept: 'application/json' } });
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(data.error || 'passage_unavailable');
  return data;
}

async function openReading(reading) {
  const section = $('readerSection');
  const body = $('readerBody');
  section.hidden = false;
  $('readerHeading').textContent = reading.label;
  body.replaceChildren(el('p', { class: 'plan-muted' }, '본문을 불러오는 중…'));
  section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const parts = await Promise.all(reading.segments.map(fetchSegment));
    body.replaceChildren();
    for (const part of parts) {
      body.append(el('h3', {}, part.citation));
      const p = el('p');
      for (const verse of part.verses) {
        p.append(el('sup', {}, String(verse.verse)), document.createTextNode(`${verse.text} `));
      }
      body.append(p);
    }
    const first = reading.segments[0];
    $('officialLink').href = `https://bible.bskorea.or.kr/bible/NKRV/${first.book}.${first.chapter}`;
  } catch {
    body.replaceChildren(el('p', { class: 'plan-note' }, '본문을 불러오지 못했습니다. 잠시 후 다시 시도하거나 대한성서공회 공식 본문을 이용해 주세요.'));
  }
}

function renderProgress() {
  const date = today();
  const year = Number(date.slice(0, 4));
  const summary = progressSummary(state.plan, [...state.done], { year, ...options() });
  $('progressBar').style.width = `${summary.percent}%`;
  $('progressMeter').setAttribute('aria-label', `올해 읽기 기록 ${summary.percent}%`);
  $('progressText').textContent = `${year}년 · ${summary.completed} / ${summary.total} 본문 (${summary.percent}%)`;
  const missed = missedReadings(state.plan, [...state.done], date, options());
  $('missedSummary').textContent = `놓친 본문 ${missed.length}개`;
  const list = $('missedList');
  list.replaceChildren();
  for (const item of missed.slice(-30).reverse()) {
    const li = readingItem(item.date, item, false);
    li.prepend(el('span', { class: 'plan-date' }, item.date.slice(5).replace('-', '/')));
    list.append(li);
  }
  if (missed.length > 30) list.append(el('li', { class: 'plan-muted' }, `가장 최근 30개만 표시합니다. 이전 본문은 월간 읽기표에서 체크할 수 있습니다.`));
}

function renderMonth() {
  if (!state.view) {
    const t = today();
    state.view = { year: Number(t.slice(0, 4)), month: Number(t.slice(5, 7)) };
  }
  const table = monthTable(state.plan, state.view.year, state.view.month, options());
  $('monthHeading').textContent = `${table.year}년 ${table.month}월`;
  const cols = table.rows.find(r => r.readings.length)?.readings.map(r => r.columnKo) || [];
  const head = el('tr');
  head.append(el('th', { scope: 'col' }, '날짜'), ...cols.map(c => el('th', { scope: 'col' }, c)));
  $('monthHead').replaceChildren(head);
  const t = today();
  const body = $('monthBody');
  body.replaceChildren();
  for (const row of table.rows) {
    const tr = el('tr', row.date === t ? { class: 'is-today', 'aria-current': 'date' } : {});
    tr.append(el('th', { scope: 'row' }, String(Number(row.date.slice(8)))));
    if (row.catchUp) {
      tr.append(el('td', { colspan: String(cols.length || 1), class: 'plan-muted' }, '따라잡기 날'));
    } else {
      for (const r of row.readings) {
        const td = el('td');
        const key = `${row.date}|${r.column}`;
        const box = el('input', { type: 'checkbox', 'aria-label': `${row.date} ${r.label} 읽음` });
        box.checked = state.done.has(key);
        box.addEventListener('change', () => {
          if (box.checked) state.done.add(key); else state.done.delete(key);
          persist(); renderProgress(); renderToday();
        });
        const btn = el('button', { type: 'button', class: 'plan-link' }, r.label);
        btn.addEventListener('click', () => openReading(r));
        td.append(box, btn);
        tr.append(td);
      }
    }
    body.append(tr);
  }
}

function shiftMonth(delta) {
  let { year, month } = state.view;
  month += delta;
  if (month < 1) { month = 12; year -= 1; }
  if (month > 12) { month = 1; year += 1; }
  state.view = { year, month };
  renderMonth();
}

function renderAll() { renderToday(); renderProgress(); renderMonth(); }

function bindControls() {
  const tzSelect = $('planTimezone');
  const zones = [...new Set([state.tz, ...TIMEZONES])];
  for (const z of zones) tzSelect.append(el('option', { value: z }, z));
  tzSelect.value = state.tz;
  tzSelect.addEventListener('change', () => { state.tz = safeTimezone(tzSelect.value); state.view = null; persist(); renderAll(); });
  $('planMode').value = state.mode;
  $('planStartYear').value = String(state.startYear);
  $('startYearLabel').hidden = state.mode !== 'two-year';
  $('planMode').addEventListener('change', () => {
    state.mode = $('planMode').value === 'two-year' ? 'two-year' : 'one-year';
    $('startYearLabel').hidden = state.mode !== 'two-year';
    persist(); renderAll();
  });
  $('planStartYear').addEventListener('change', () => {
    const y = Number($('planStartYear').value);
    if (Number.isInteger(y) && y >= 2000 && y <= 2200) { state.startYear = y; persist(); renderAll(); }
  });
  $('fontUp').addEventListener('click', () => { state.font = Math.min(1.5, Math.round((state.font + 0.1) * 10) / 10); persist(); applyView(); });
  $('fontDown').addEventListener('click', () => { state.font = Math.max(0.9, Math.round((state.font - 0.1) * 10) / 10); persist(); applyView(); });
  $('themeToggle').addEventListener('click', () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; persist(); applyView(); });
  $('monthPrev').addEventListener('click', () => shiftMonth(-1));
  $('monthNext').addEventListener('click', () => shiftMonth(1));
  $('readerClose').addEventListener('click', () => { $('readerSection').hidden = true; });
}

async function boot() {
  applyView();
  bindControls();
  try {
    const response = await fetch('/bible/data/plans/mccheyne.json');
    if (!response.ok) throw new Error('plan_unavailable');
    state.plan = await response.json();
    const p = state.plan.provenance;
    $('provenanceText').textContent = `읽기표 데이터: ${p.dataset} (${p.license}), 날짜별 표본을 BibleGateway 맥체인 표와 교차 확인 · 변환 ${p.convertedAt}`;
    renderAll();
  } catch {
    $('todayMeta').textContent = '읽기표를 불러오지 못했습니다. 새로고침해 주세요.';
  }
}

boot();
