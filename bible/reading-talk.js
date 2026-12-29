// 읽기와 말씀대화를 잇는 공용 모듈 — 읽던 본문을 그대로 들고 두 화면을 오간다.
// 대화 내용은 이 탭(sessionStorage)에만 잠시 두고, 읽기 기록은 읽기표와 같은 저장소를 쓴다.
import { DEFAULT_TIMEZONE, buildPace, isIsoDate, isPaceId, localDate, paceReadingsForDate, readingsForDate, safeTimezone } from './reading-plan.js';

export const PLAN_STORE_KEY = 'ekodi.bible.plan.v1';
export const TALK_KEY = 'ekodi.bible.talk.v1';

function read(storage, key) {
  try { return JSON.parse(storage.getItem(key) || '{}') || {}; } catch { return {}; }
}
function write(storage, key, value) {
  try { storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export function loadTalk(storage) {
  const talk = read(storage, TALK_KEY);
  return talk.anchor?.label && (talk.anchor.reference || talk.anchor.segments?.length) ? talk : null;
}
export function saveTalk(storage, talk) { return write(storage, TALK_KEY, talk); }
export function clearTalk(storage) { try { storage.removeItem(TALK_KEY); } catch { /* 저장소 차단 */ } }

// 본문(여러 개면 합쳐서) → 대화에 들고 갈 닻. next는 오늘 이어 읽을 본문들.
export function anchorFrom(readings, { paceId = '', next = [], verse = null } = {}) {
  const slim = r => ({ label: r.label, segments: r.segments, keys: [r.key], paceId });
  return {
    label: readings.map(r => r.label).join(' · '),
    segments: readings.flatMap(r => r.segments),
    keys: readings.map(r => r.key),
    paceId,
    verse,
    next: next.map(slim),
  };
}

// 읽기표에서 고른 방식 그대로, 오늘 읽을 본문과 읽음 여부
export function todaySelection({ plan, paceData, storage, now = new Date(), timeZone = DEFAULT_TIMEZONE }) {
  const store = read(storage, PLAN_STORE_KEY);
  const date = localDate(safeTimezone(store.tz || timeZone), now);
  const record = isPaceId(store.paceId) ? store.paces?.[store.paceId] : null;
  if (record && isIsoDate(record.start)) {
    const pace = buildPace(paceData, store.paceId);
    const day = paceReadingsForDate(pace, record.start, date);
    const note = { before: '아직 시작일 전입니다.', after: '1독 기간이 끝났습니다. 남은 본문은 읽기표에서 이어 읽을 수 있습니다.', reading: '' }[day.phase];
    return { title: `성경 ${pace.nameKo}${day.phase === 'reading' ? ` · ${day.dayNumber}일째` : ''}`, date, paceId: store.paceId, readings: day.readings, done: new Set(record.done || []), note };
  }
  const mode = store.mode === 'two-year' ? 'two-year' : 'one-year';
  const day = readingsForDate(plan, date, { mode, startYear: Number(store.startYear) || undefined });
  return {
    title: '맥체인 읽기표', date, paceId: '', done: new Set(store.done || []),
    readings: day.readings.map(r => ({ ...r, key: `${date}|${r.column}` })),
    note: day.catchUp ? '오늘은 놓친 말씀을 다시 읽는 날입니다.' : '',
  };
}

export function isRead(storage, { keys = [], paceId = '' }) {
  const store = read(storage, PLAN_STORE_KEY);
  const done = new Set((paceId ? store.paces?.[paceId]?.done : store.done) || []);
  return keys.length > 0 && keys.every(key => done.has(key));
}

// 읽기표 화면이 다음에 열릴 때 에코디ID로도 올린다(읽기표의 병합 규칙).
export function markRead(storage, { keys = [], paceId = '' }) {
  const store = read(storage, PLAN_STORE_KEY);
  const holder = paceId ? store.paces?.[paceId] : store;
  if (!holder || !keys.length) return false;
  holder.done = [...new Set([...(holder.done || []), ...keys])];
  return write(storage, PLAN_STORE_KEY, store);
}
