import { DEFAULT_TIMEZONE, PACE_IDS, addDays, buildPace, daysInMonth, isIsoDate, isPaceId, localDate, missedReadings, monthTable, paceMissed, paceProgress, paceReadingsForDate, progressSummary, readingsForDate, safeTimezone } from '/bible/reading-plan.js';
import { anchorFrom, saveTalk } from '/bible/reading-talk.js';
import { NARRATION, SPEEDS, createBiblePlayer, listeningMinutes, safeNarrator, safeSpeed } from '/bible/plan-audio.js';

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

// 1독 기록: { [paceId]: { start, run, done:Set } } — run은 에코디ID에 저장된 '회차' 표식
function readPaces(saved) {
  const out = {};
  for (const id of PACE_IDS) {
    const item = saved?.[id];
    if (item && isIsoDate(item.start)) out[id] = { start: item.start, run: item.run || null, done: new Set(Array.isArray(item.done) ? item.done : []) };
  }
  return out;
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
  paceData: null,
  paces: readPaces(store.paces),
  paceId: isPaceId(store.paceId) && isIsoDate(store.paces?.[store.paceId]?.start) ? store.paceId : '',
  speed: safeSpeed(store.speed),
  narrator: safeNarrator(store.narrator),
};

function persist() {
  scheduleSettingsSync();
  writeStore({ mode: state.mode, startYear: state.startYear, tz: state.tz, done: [...state.done], font: state.font, theme: state.theme,
    paceId: state.paceId, speed: state.speed, narrator: state.narrator,
    paces: Object.fromEntries(Object.entries(state.paces).map(([id, p]) => [id, { start: p.start, run: p.run, done: [...p.done] }])) });
}
function options() { return { mode: state.mode, startYear: state.startYear }; }
function today() { return localDate(state.tz); }

// 지금 고른 1독 표. 맥체인 방식이면 null.
const builtPaces = new Map();
function activePace() {
  if (!state.paceId || !state.paceData) return null;
  if (!builtPaces.has(state.paceId)) builtPaces.set(state.paceId, buildPace(state.paceData, state.paceId));
  return { plan: builtPaces.get(state.paceId), record: state.paces[state.paceId] };
}
function withKeys(date, readings) { return readings.map(r => ({ ...r, key: `${date}|${r.column}` })); }
function isDone(key) { return (state.paceId ? state.paces[state.paceId].done : state.done).has(key); }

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
  const meta = [formatKoDate(date)];
  const pace = activePace();
  let readings; let note = '';
  if (pace) {
    const { plan, record } = pace;
    const day = paceReadingsForDate(plan, record.start, date);
    const end = addDays(record.start, plan.dayCount - 1);
    readings = day.readings;
    if (day.phase === 'reading') meta.push(`${plan.dayCount}일 중 ${day.dayNumber}일째`, `${formatKoDate(end)}에 마침`);
    if (day.phase === 'before') note = `${formatKoDate(record.start)}에 시작합니다. 오늘부터 읽으려면 위의 1독 시작일을 오늘로 바꾸세요.`;
    if (day.phase === 'after') note = `${plan.nameKo} 기간이 ${formatKoDate(end)}에 끝났습니다. 남은 본문은 아래 '놓친 본문'에서 이어 읽을 수 있습니다.`;
  } else {
    const day = readingsForDate(state.plan, date, options());
    readings = withKeys(date, day.readings);
    note = day.note || '';
    if (day.dayNumber) meta.push(`${day.dayNumber}일째`);
    if (day.planYear) meta.push(`2년 통독 ${day.planYear}년차`);
  }
  todays = readings;
  $('planTitle').textContent = pace ? `성경 ${pace.plan.nameKo}` : '맥체인 성경읽기표';
  $('todayMeta').textContent = meta.join(' · ');
  $('todayNote').hidden = !note;
  $('todayNote').textContent = note;
  $('listenToday').hidden = !(player.supported && readings.length > 1);
  $('listenToday').onclick = () => openReadings(readings, true);
  const list = $('todayList');
  list.replaceChildren();
  for (const reading of readings) list.append(readingItem(reading, true));
}

function readingItem(reading, large) {
  const { key } = reading;
  const li = el('li', { class: large ? 'plan-reading' : 'plan-reading compact' });
  const label = el('label', { class: 'plan-check' });
  const box = el('input', { type: 'checkbox', 'aria-label': `${reading.label} 읽음` });
  box.checked = isDone(key);
  box.addEventListener('change', () => {
    setDone(key, box.checked);
    renderAll();
  });
  label.append(box, el('span', { class: 'plan-col' }, reading.columnKo), el('strong', {}, reading.label));
  const open = el('button', { type: 'button', class: 'plan-read', 'aria-label': `${reading.label} 본문 읽기` }, '읽기');
  open.addEventListener('click', () => openReadings([reading], false));
  const actions = el('div', { class: 'plan-actions' });
  actions.append(open);
  if (player.supported) {
    const listen = el('button', { type: 'button', class: 'plan-listen', 'aria-label': `${reading.label} 듣기` }, '듣기');
    listen.addEventListener('click', () => openReadings([reading], true));
    actions.append(listen);
  }
  li.append(label, actions);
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

// ---- 본문과 낭독 ----
const speech = { nodes: [], characters: 0, last: -1 };
const player = createBiblePlayer(window, { speed: state.speed, narrator: state.narrator, onChange: renderPlayer });
let openToken = 0;
let todays = []; // 오늘의 본문 (다음 본문 안내용)
const opened = { readings: [], verse: null, node: null };

async function openReadings(readings, listen) {
  const token = ++openToken;
  const section = $('readerSection');
  const body = $('readerBody');
  if (listen) player.unlock();
  setSpeech([], []);
  Object.assign(opened, { readings, verse: null, node: null });
  section.hidden = false;
  $('readerAfter').hidden = true;
  $('player').hidden = true;
  $('playerUnsupported').hidden = player.supported;
  $('readerHeading').textContent = readings.map(r => r.label).join(' · ');
  body.replaceChildren(el('p', { class: 'plan-muted' }, '본문을 불러오는 중…'));
  section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const segments = readings.flatMap(r => r.segments);
  try {
    const parts = await Promise.all(segments.map(fetchSegment));
    if (token !== openToken) return;
    const texts = []; const nodes = [];
    body.replaceChildren();
    for (const part of parts) {
      const heading = el('h3', {}, part.citation);
      const where = verse => ({ book: part.book.id, chapter: part.chapter, verse });
      texts.push({ text: spokenCitation(part), at: where(0) }); nodes.push(heading);
      const p = el('p');
      for (const verse of part.verses) {
        const span = el('span', { class: 'plan-verse' });
        span.append(el('sup', {}, String(verse.verse)), document.createTextNode(`${verse.text} `));
        const at = texts.length;
        // 낭독 중에는 누른 절부터 듣고, 조용히 읽을 때는 대화할 구절로 고른다.
        span.addEventListener('click', () => {
          if (player.status === 'playing' || player.status === 'paused') player.playFrom(at);
          else pickVerse(span, { book: part.book.id, chapter: part.chapter, verse: verse.verse, label: `${part.book.name} ${part.chapter}:${verse.verse}` });
        });
        texts.push({ text: verse.text, at: where(verse.verse) }); nodes.push(span);
        p.append(span);
      }
      body.append(heading, p);
    }
    $('officialLink').href = `https://bible.bskorea.or.kr/bible/NKRV/${segments[0].book}.${segments[0].chapter}`;
    setSpeech(texts, nodes);
    $('player').hidden = !player.supported;
    renderAfter();
    $('readerAfter').hidden = false;
    if (listen) player.play();
  } catch {
    if (token !== openToken) return;
    body.replaceChildren(el('p', { class: 'plan-note' }, '본문을 불러오지 못했습니다. 잠시 후 다시 시도하거나 대한성서공회 공식 본문을 이용해 주세요.'));
  }
}

// ---- 읽은 뒤: 대화 · 읽음 · 다음 본문 ----
function nextReadings() {
  const last = Math.max(...opened.readings.map(r => todays.findIndex(t => t.key === r.key)));
  return last < 0 ? [] : todays.slice(last + 1);
}
function pickVerse(node, verse) {
  opened.node?.classList.remove('is-picked');
  const same = opened.node === node;
  opened.node = same ? null : node;
  opened.verse = same ? null : verse;
  opened.node?.classList.add('is-picked');
  renderAfter();
}
function renderAfter() {
  const done = opened.readings.every(r => isDone(r.key));
  $('afterTalk').textContent = opened.verse ? `${opened.verse.label} 말씀으로 대화하기` : '이 말씀으로 대화하기';
  $('afterDone').textContent = done ? '읽음 표시됨' : '읽음으로 표시';
  $('afterDone').setAttribute('aria-pressed', String(done));
  const [next] = nextReadings();
  $('afterNext').hidden = !next;
  $('afterNext').textContent = next ? `다음 본문 · ${next.label}` : '';
}
function markOpened(done) {
  for (const reading of opened.readings) setDone(reading.key, done);
  renderAll();
  renderAfter();
}
function bindAfter() {
  $('afterTalk').addEventListener('click', () => {
    player.stop();
    saveTalk(sessionStorage, { anchor: anchorFrom(opened.readings, { paceId: state.paceId, next: nextReadings(), verse: opened.verse }) });
    location.assign('/bible/conversation');
  });
  $('afterDone').addEventListener('click', () => markOpened($('afterDone').getAttribute('aria-pressed') !== 'true'));
  $('afterNext').addEventListener('click', () => { const [next] = nextReadings(); if (next) openReadings([next], false); });
}
// 첫 화면·대화 화면에서 '읽기'를 누르고 온 경우 그 본문을 바로 연다.
function openRequested() {
  const wanted = new URLSearchParams(location.hash.slice(1)).get('read');
  const reading = wanted && todays.find(r => r.column === wanted);
  if (!reading) return;
  history.replaceState({}, '', location.pathname);
  openReadings([reading], false);
}

// '창세기 1'은 '창세기 1장', 시편은 '편'으로 읽는다.
function spokenCitation(part) {
  const unit = part.book?.id === 'PSA' ? '편' : '장';
  return `${part.book?.name || part.citation} ${part.chapter}${unit}`;
}

function setSpeech(texts, nodes) {
  speech.nodes = nodes;
  speech.characters = texts.reduce((sum, t) => sum + t.text.length, 0);
  speech.last = -1;
  player.load(texts);
}

function renderPlayer({ status, index, total, source }) {
  const playing = status === 'playing';
  $('playerToggle').textContent = playing ? '멈춤' : status === 'paused' ? '계속' : status === 'done' ? '다시' : '듣기';
  const minutes = total ? `약 ${listeningMinutes(speech.characters, state.speed)}분 분량` : '';
  const substitute = NARRATION.ready && playing && source === 'device' ? ' · 이 장은 녹음 준비 중이라 기기 음성으로 읽습니다' : '';
  $('playerStatus').textContent = status === 'error' ? '낭독이 중단되었습니다. 듣기를 다시 눌러 주세요.'
    : status === 'done' ? '낭독을 마쳤습니다.'
      : playing || status === 'paused' ? `${index + 1} / ${total} · ${minutes}${substitute}` : minutes;
  const at = playing || status === 'paused' ? index : -1;
  if (at === speech.last) return;
  const before = speech.nodes[speech.last];
  const node = speech.nodes[at];
  before?.classList.remove('is-reading');
  node?.classList.add('is-reading');
  // 읽던 절이 화면에 보일 때만 따라간다. 다른 곳을 보고 있으면 화면을 빼앗지 않는다.
  if (node && (!before || inView(before))) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  speech.last = at;
}

function inView(node) {
  const box = node.getBoundingClientRect();
  return box.bottom > 0 && box.top < window.innerHeight;
}

function showSpeed() {
  $('speedToggle').textContent = `${state.speed}배 ${$('speedPanel').hidden ? '▾' : '▴'}`;
  $('speedToggle').setAttribute('aria-label', `낭독 속도 ${state.speed}배`);
  $('speedToggle').setAttribute('aria-expanded', String(!$('speedPanel').hidden));
  for (const button of $('speedPanel').children) button.setAttribute('aria-pressed', String(Number(button.dataset.speed) === state.speed));
}
function showNarrator() {
  for (const button of $('narratorButtons').children) button.setAttribute('aria-pressed', String(button.dataset.narrator === state.narrator));
}

function bindPlayer() {
  for (const speed of SPEEDS) {
    const button = el('button', { type: 'button', 'data-speed': String(speed) }, `${speed}배`);
    button.addEventListener('click', () => { state.speed = speed; player.setSpeed(speed); showSpeed(); persist(); });
    $('speedPanel').append(button);
  }
  showSpeed();
  $('narratorButtons').hidden = !NARRATION.ready;
  for (const [id, label] of NARRATION.voices) {
    const button = el('button', { type: 'button', 'data-narrator': id }, label);
    button.addEventListener('click', () => { state.narrator = id; player.setNarrator(id); showNarrator(); persist(); });
    $('narratorButtons').append(button);
  }
  showNarrator();
  $('speedToggle').addEventListener('click', () => { $('speedPanel').hidden = !$('speedPanel').hidden; showSpeed(); });
  $('playerToggle').addEventListener('click', () => { if (player.status === 'playing') player.pause(); else player.play(); });
  $('playerPrev').addEventListener('click', () => player.step(-1));
  $('playerNext').addEventListener('click', () => player.step(1));
  // 처음으로: 속도는 1배로, 위치는 본문 맨 앞으로
  $('playerReset').addEventListener('click', () => {
    state.speed = 1;
    player.reset();
    showSpeed();
    persist();
    $('readerSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  window.addEventListener('pagehide', () => player.stop());
}

function renderProgress() {
  const date = today();
  const year = Number(date.slice(0, 4));
  const pace = activePace();
  const summary = pace ? paceProgress(pace.plan, pace.record.done) : progressSummary(state.plan, [...state.done], { year, ...options() });
  $('progressBar').style.width = `${summary.percent}%`;
  $('progressMeter').setAttribute('aria-label', `읽기 기록 ${summary.percent}%`);
  $('progressText').textContent = `${pace ? pace.plan.nameKo : `${year}년`} · ${summary.completed} / ${summary.total} 본문 (${summary.percent}%)`;
  $('paceRestart').hidden = !(pace && summary.completed);
  const missed = pace ? paceMissed(pace.plan, pace.record.start, pace.record.done, date)
    : missedReadings(state.plan, [...state.done], date, options()).map(m => ({ ...m, key: `${m.date}|${m.column}` }));
  $('missedSummary').textContent = `놓친 본문 ${missed.length}개`;
  const list = $('missedList');
  list.replaceChildren();
  for (const item of missed.slice(-30).reverse()) {
    const li = readingItem(item, false);
    li.prepend(el('span', { class: 'plan-date' }, item.date.slice(5).replace('-', '/')));
    list.append(li);
  }
  if (missed.length > 30) list.append(el('li', { class: 'plan-muted' }, `가장 최근 30개만 표시합니다. 이전 본문은 월간 읽기표에서 체크할 수 있습니다.`));
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 한 달을 가로로 이은 날짜 띠. 날짜를 누르면 그날 본문이 펼쳐지고 다시 누르면 접힌다.
function renderMonth() {
  const t = today();
  const fresh = !state.view;
  if (fresh) state.view = { year: Number(t.slice(0, 4)), month: Number(t.slice(5, 7)) };
  const pace = activePace();
  const table = pace ? paceMonth(pace, state.view.year, state.view.month) : monthTable(state.plan, state.view.year, state.view.month, options());
  $('monthHeading').textContent = `${table.year}년 ${table.month}월`;
  const strip = $('monthDays');
  const monthId = `${table.year}-${table.month}`;
  const moved = fresh || strip.dataset.month !== monthId;
  const scroll = strip.scrollLeft;
  strip.dataset.month = monthId;
  const rows = table.rows.map(row => ({ ...row, readings: pace ? row.readings : withKeys(row.date, row.readings) }));
  if (!rows.some(row => row.date === state.openDay)) state.openDay = '';
  strip.replaceChildren(...rows.map(row => {
    const total = row.readings.length;
    const done = row.readings.filter(r => isDone(r.key)).length;
    const full = total > 0 && done === total;
    const status = full ? '모두 읽음' : done ? `${total}개 중 ${done}개 읽음` : total ? '아직 읽지 않음' : '본문 없음';
    const day = Number(row.date.slice(8));
    const weekday = WEEKDAYS[new Date(`${row.date}T00:00:00Z`).getUTCDay()];
    const button = el('button', {
      type: 'button', 'data-date': row.date, 'aria-expanded': String(state.openDay === row.date), 'aria-controls': 'dayDetail',
      class: ['plan-day', full && 'is-full', done && !full && 'is-part', row.date === t && 'is-today'].filter(Boolean).join(' '),
      'aria-label': `${table.month}월 ${day}일 ${weekday}요일, ${status}`,
      ...(row.date === t ? { 'aria-current': 'date' } : {}),
    });
    button.append(el('small', {}, weekday), el('strong', {}, String(day)), el('span', {}, full ? '✓' : done ? `${done}/${total}` : total ? '·' : '–'));
    button.addEventListener('click', () => { state.openDay = state.openDay === row.date ? '' : row.date; renderMonth(); });
    return button;
  }));
  if (moved) {
    const target = strip.querySelector('.is-today');
    strip.scrollLeft = target ? target.offsetLeft - strip.offsetLeft - (strip.clientWidth - target.offsetWidth) / 2 : 0;
  } else strip.scrollLeft = scroll;
  renderDay(rows.find(row => row.date === state.openDay), Boolean(pace));
}

function renderDay(row, isPace) {
  const host = $('dayDetail');
  host.hidden = !row;
  if (!row) { host.replaceChildren(); return; }
  const list = el('ol', { class: 'plan-readings' });
  for (const reading of row.readings) list.append(readingItem(reading, true));
  const empty = row.catchUp ? '놓친 말씀을 따라잡는 날입니다.' : isPace && row.phase === 'before' ? '1독 시작 전입니다.' : '1독 기간이 끝난 날입니다.';
  host.replaceChildren(el('strong', {}, formatKoDate(row.date)), row.readings.length ? list : el('p', { class: 'plan-muted' }, empty));
}

function paceMonth({ plan, record }, year, month) {
  const rows = Array.from({ length: daysInMonth(year, month) }, (_, i) => paceReadingsForDate(plan, record.start, `${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`));
  return { year, month, rows };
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
  showMode();
  $('planMode').addEventListener('change', () => {
    const value = $('planMode').value;
    if (isPaceId(value)) {
      state.paceId = value;
      state.paces[value] ||= { start: today(), run: null, done: new Set() };
    } else {
      state.paceId = '';
      state.mode = value === 'two-year' ? 'two-year' : 'one-year';
    }
    state.view = null;
    showMode(); persist(); schedulePaceSync(); renderAll();
  });
  $('paceStart').addEventListener('change', () => {
    const value = $('paceStart').value;
    if (!state.paceId || !isIsoDate(value)) { showMode(); return; }
    state.paces[state.paceId].start = value;
    state.view = null;
    persist(); schedulePaceSync(); renderAll();
  });
  $('paceRestart').addEventListener('click', restartPace);
  $('planStartYear').addEventListener('change', () => {
    const y = Number($('planStartYear').value);
    if (Number.isInteger(y) && y >= 2000 && y <= 2200) { state.startYear = y; persist(); renderAll(); }
  });
  $('fontUp').addEventListener('click', () => { state.font = Math.min(1.5, Math.round((state.font + 0.1) * 10) / 10); persist(); applyView(); });
  $('fontDown').addEventListener('click', () => { state.font = Math.max(0.9, Math.round((state.font - 0.1) * 10) / 10); persist(); applyView(); });
  $('themeToggle').addEventListener('click', () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; persist(); applyView(); });
  $('monthPrev').addEventListener('click', () => shiftMonth(-1));
  $('monthNext').addEventListener('click', () => shiftMonth(1));
  $('readerClose').addEventListener('click', () => { openToken += 1; player.stop(); $('readerSection').hidden = true; });
  bindPlayer();
  bindAfter();
}

function showMode() {
  $('planMode').value = state.paceId || state.mode;
  $('planStartYear').value = String(state.startYear);
  $('startYearLabel').hidden = Boolean(state.paceId) || state.mode !== 'two-year';
  $('paceStartLabel').hidden = !state.paceId;
  $('paceStart').value = state.paceId ? state.paces[state.paceId].start : '';
}

// ---- 에코디ID 저장 (로그인 시) — 서버 오류·미배포 시 이 기기 저장으로 안전하게 유지 ----
const cfg = window.EKODI_BIBLE_CONFIG || {};
const sync = { sb: null, user: null, ready: false, settingsTimer: 0 };

function setSyncStatus(text, showLogin = false) {
  $('syncStatus').textContent = text;
  $('syncLogin').hidden = !showLogin;
}

function setDone(key, done) {
  if (state.paceId) { setPaceDone(state.paceId, key, done); return; }
  if (done) state.done.add(key); else state.done.delete(key);
  persist();
  if (!sync.ready) return;
  const [date, column] = key.split('|');
  const query = done
    ? sync.sb.from('bible_reading_progress').upsert({ user_id: sync.user.id, plan_id: 'mccheyne', reading_date: date, column_id: column }, { onConflict: 'user_id,plan_id,reading_date,column_id', ignoreDuplicates: true })
    : sync.sb.from('bible_reading_progress').delete().eq('user_id', sync.user.id).eq('plan_id', 'mccheyne').eq('reading_date', date).eq('column_id', column);
  query.then(({ error }) => { if (error) setSyncStatus('저장 연결이 잠시 끊겼습니다 · 이 기기에는 저장됨'); });
}

function scheduleSettingsSync() {
  if (!sync.ready) return;
  clearTimeout(sync.settingsTimer);
  sync.settingsTimer = setTimeout(() => {
    sync.sb.from('bible_reading_settings').upsert({ user_id: sync.user.id, plan_id: 'mccheyne', mode: state.mode, start_year: state.startYear, timezone: state.tz, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
      .then(({ error }) => { if (error) setSyncStatus('설정 저장이 잠시 끊겼습니다 · 이 기기에는 저장됨'); });
  }, 600);
}

// 1독 기록 저장 — 표가 아직 없거나 연결이 끊기면 이 기기 저장만으로 그대로 동작한다.
const paceSync = { ready: false, timer: 0 };
const PACE_OFFLINE = '1독 기록 저장이 잠시 끊겼습니다 · 이 기기에는 저장됨';

function paceRow(id, key) {
  const [day, column] = key.split('|');
  return { user_id: sync.user.id, plan_id: id, day_number: Number(day), column_id: column };
}
function uploadPace(id, keys) {
  return sync.sb.from('bible_pace_progress').upsert(keys.map(key => paceRow(id, key)), { onConflict: 'user_id,plan_id,day_number,column_id', ignoreDuplicates: true });
}

function setPaceDone(id, key, done) {
  const { done: set } = state.paces[id];
  if (done) set.add(key); else set.delete(key);
  persist();
  if (!paceSync.ready) return;
  const query = done ? uploadPace(id, [key]) : sync.sb.from('bible_pace_progress').delete().match(paceRow(id, key));
  query.then(({ error }) => { if (error) setSyncStatus(PACE_OFFLINE); });
}

function savePacePlans() {
  const rows = Object.entries(state.paces).map(([id, p]) => {
    p.run ||= crypto.randomUUID();
    return { user_id: sync.user.id, plan_id: id, start_date: p.start, run_id: p.run, is_active: id === state.paceId, updated_at: new Date().toISOString() };
  });
  persist();
  return rows.length ? sync.sb.from('bible_pace_plans').upsert(rows, { onConflict: 'user_id,plan_id' }) : Promise.resolve({ error: null });
}
function schedulePaceSync() {
  if (!paceSync.ready) return;
  clearTimeout(paceSync.timer);
  paceSync.timer = setTimeout(() => savePacePlans().then(({ error }) => { if (error) setSyncStatus(PACE_OFFLINE); }), 600);
}

async function restartPace() {
  const id = state.paceId;
  if (!id || !window.confirm('지금까지의 1독 기록을 모두 지우고 오늘부터 새로 시작할까요? 지운 기록은 되돌릴 수 없습니다.')) return;
  if (paceSync.ready) {
    const { error } = await sync.sb.from('bible_pace_progress').delete().match({ user_id: sync.user.id, plan_id: id });
    if (error) { setSyncStatus('기록을 비우지 못했습니다 · 잠시 후 다시 시도해 주세요'); return; }
  }
  state.paces[id] = { start: today(), run: null, done: new Set() };
  state.view = null;
  showMode(); persist(); schedulePaceSync(); renderAll();
}

async function loadPaces() {
  const plans = await sync.sb.from('bible_pace_plans').select('plan_id,start_date,run_id,is_active').eq('user_id', sync.user.id);
  if (plans.error) return false;
  const saved = plans.data.filter(row => isPaceId(row.plan_id));
  const pending = [];
  for (const row of saved) {
    const { data, error } = await sync.sb.from('bible_pace_progress').select('day_number,column_id').eq('user_id', sync.user.id).eq('plan_id', row.plan_id).limit(1000);
    if (error) return false;
    const local = state.paces[row.plan_id];
    // 다른 기기에서 새로 시작한 회차라면 이 기기의 지난 회차 기록은 합치지 않는다.
    const keep = local && (!local.run || local.run === row.run_id) ? [...local.done] : [];
    const server = new Set(data.map(r => `${r.day_number}|${r.column_id}`));
    pending.push([row.plan_id, { start: row.start_date, run: row.run_id, done: new Set([...server, ...keep]) }, keep.filter(k => !server.has(k))]);
  }
  for (const [id, record] of pending) state.paces[id] = record;
  if (saved.length) state.paceId = saved.find(row => row.is_active)?.plan_id || '';
  const uploads = pending.map(([id, , missing]) => [id, missing]);
  for (const id of Object.keys(state.paces)) if (!saved.some(row => row.plan_id === id)) uploads.push([id, [...state.paces[id].done]]);
  if (Object.keys(state.paces).length > saved.length && (await savePacePlans()).error) return false;
  for (const [id, keys] of uploads) if (keys.length && (await uploadPace(id, keys)).error) return false;
  return true;
}

function loginUrl() {
  const url = new URL(cfg.authUrl || 'https://ekodi.kr/auth/?site=bible');
  url.searchParams.set('site', 'bible');
  url.searchParams.set('return_to', `${location.origin}${location.pathname}`);
  return url.href;
}

async function startSync() {
  if (!(cfg.dataEnabled && cfg.supabaseUrl && cfg.supabasePublishableKey)) return;
  $('syncLogin').addEventListener('click', () => location.assign(loginUrl()));
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sync.sb = createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, { auth: { detectSessionInUrl: true, persistSession: true } });
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.get('ekodi_token')) {
      await sync.sb.auth.verifyOtp({ token_hash: params.get('ekodi_token'), type: params.get('ekodi_type') || 'email' });
      history.replaceState({}, document.title, location.pathname);
    }
    const { data } = await sync.sb.auth.getSession();
    sync.user = data.session?.user || null;
    if (!sync.user) { setSyncStatus('이 기기에 저장됩니다 · 로그인하면 다른 기기에서도 이어집니다', true); return; }
    const [rows, settings] = await Promise.all([
      sync.sb.from('bible_reading_progress').select('reading_date,column_id').eq('user_id', sync.user.id).eq('plan_id', 'mccheyne').limit(20000),
      sync.sb.from('bible_reading_settings').select('mode,start_year,timezone').eq('user_id', sync.user.id).maybeSingle(),
    ]);
    if (rows.error || settings.error) { setSyncStatus('에코디ID 저장 준비 중 · 지금은 이 기기에 저장됩니다'); return; }
    const server = new Set(rows.data.map(r => `${r.reading_date}|${r.column_id}`));
    const localOnly = [...state.done].filter(k => !server.has(k) && /^\d{4}-\d{2}-\d{2}\|(family|secret)-[12]$/.test(k));
    for (const k of server) state.done.add(k);
    if (settings.data) {
      state.mode = settings.data.mode === 'two-year' ? 'two-year' : 'one-year';
      state.startYear = Number(settings.data.start_year) || state.startYear;
      state.tz = safeTimezone(settings.data.timezone);
    }
    sync.ready = true;
    if (localOnly.length) {
      const payload = localOnly.map(k => { const [d, c] = k.split('|'); return { user_id: sync.user.id, plan_id: 'mccheyne', reading_date: d, column_id: c }; });
      const { error } = await sync.sb.from('bible_reading_progress').upsert(payload, { onConflict: 'user_id,plan_id,reading_date,column_id', ignoreDuplicates: true });
      if (error) setSyncStatus('일부 기록을 올리지 못했습니다 · 이 기기에는 저장됨');
    }
    if (!settings.data) scheduleSettingsSync();
    paceSync.ready = await loadPaces().catch(() => false);
    persist();
    syncControls();
    state.view = null;
    renderAll();
    const name = sync.user.user_metadata?.full_name || sync.user.user_metadata?.name || sync.user.email?.split('@')[0] || '에코디 회원';
    setSyncStatus(paceSync.ready || !state.paceId
      ? `${name}님의 에코디ID에 저장됩니다 · 다른 기기에서도 이어집니다`
      : '1독 기록은 지금 이 기기에 저장됩니다');
  } catch {
    sync.ready = false;
    setSyncStatus('에코디ID 연결을 하지 못했습니다 · 이 기기에 저장됩니다');
  }
}

function syncControls() {
  showMode();
  const tzSelect = $('planTimezone');
  if (![...tzSelect.options].some(o => o.value === state.tz)) tzSelect.append(el('option', { value: state.tz }, state.tz));
  tzSelect.value = state.tz;
}

async function boot() {
  applyView();
  bindControls();
  try {
    const [response, paceResponse] = await Promise.all([fetch(`${API}/plans/mccheyne/data`), fetch(`${API}/plans/whole-bible/data`)]);
    if (!response.ok || !paceResponse.ok) throw new Error('plan_unavailable');
    state.plan = await response.json();
    state.paceData = await paceResponse.json();
    const p = state.plan.provenance;
    $('provenanceText').textContent = `읽기표 데이터: ${p.dataset} (${p.license}), 날짜별 표본을 BibleGateway 맥체인 표와 교차 확인 · 변환 ${p.convertedAt}`;
    renderAll();
    openRequested();
    await startSync();
  } catch {
    $('todayMeta').textContent = '읽기표를 불러오지 못했습니다. 새로고침해 주세요.';
  }
}

boot();
