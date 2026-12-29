// EKODI-BIBLE-READING-PLAN-001 — 맥체인 등 읽기표 엔진 (브라우저·워커 공용, 외부 의존 없음)
//
// 원칙
// - 표준 읽기표(plan.days)는 읽기 전용 정본이다. 날짜 계산은 표를 바꾸지 않는다.
// - 날짜는 항상 참여자 시간대 기준 달력 날짜(YYYY-MM-DD)로 해석한다.
// - 2월 29일은 맥체인 원표에 없는 날이므로 '놓친 본문 따라잡기' 날로 둔다.
//   3월 1일 이후 본문은 평년과 같은 날짜에 그대로 이어진다.
// - 2년 통독: 첫해는 가정 읽기(1·2열), 둘째 해는 개인 읽기(3·4열).

export const READING_PLAN_POLICY_ID = 'EKODI-BIBLE-READING-PLAN-001';
export const DEFAULT_TIMEZONE = 'Asia/Seoul';
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isIsoDate(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const [y, m, d] = match.slice(1).map(Number);
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth(y, m);
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year, month) {
  return month === 2 && isLeapYear(year) ? 29 : MONTH_DAYS[month - 1];
}

export function safeTimezone(value) {
  const tz = String(value || '').trim();
  if (!tz) return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(0);
    return tz;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

// 지금(now) 시점, 해당 시간대의 달력 날짜
export function localDate(timeZone = DEFAULT_TIMEZONE, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTimezone(timeZone), year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = type => parts.find(p => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

// 평년 기준 0..364 위치. 2월 29일은 null.
export function planDayIndex(isoDate) {
  if (!isIsoDate(isoDate)) throw new RangeError('invalid_date');
  const [, m, d] = isoDate.split('-').map(Number);
  if (m === 2 && d === 29) return null;
  let index = d - 1;
  for (let i = 0; i < m - 1; i += 1) index += MONTH_DAYS[i];
  return index;
}

export function validatePlan(plan) {
  if (!plan || plan.schema !== 'ekodi.reading-plan.v1') throw new TypeError('invalid_plan_schema');
  if (!Array.isArray(plan.days) || plan.days.length !== 365) throw new TypeError('plan_must_have_365_days');
  for (const day of plan.days) {
    if (!Array.isArray(day) || day.length !== plan.columns.length) throw new TypeError('plan_day_column_mismatch');
  }
  return true;
}

function planYearOf(year, startYear) {
  const start = Number(startYear) || year;
  return ((year - start) % 2 + 2) % 2 === 0 ? 1 : 2;
}

export function columnsFor(mode = 'one-year', year, startYear) {
  if (mode !== 'two-year') return [0, 1, 2, 3];
  return planYearOf(year, startYear) === 1 ? [0, 1] : [2, 3];
}

export function readingsForDate(plan, isoDate, options = {}) {
  validatePlan(plan);
  const mode = options.mode === 'two-year' ? 'two-year' : 'one-year';
  const year = Number(isoDate.slice(0, 4));
  const index = planDayIndex(isoDate);
  const base = { planId: plan.id, date: isoDate, mode, policy: READING_PLAN_POLICY_ID };
  if (mode === 'two-year') base.planYear = planYearOf(year, options.startYear);
  if (index === null) {
    return { ...base, dayNumber: null, catchUp: true, note: '2월 29일은 맥체인 원표에 없는 날입니다. 놓친 본문을 다시 읽는 날로 사용하세요.', readings: [] };
  }
  const cols = columnsFor(mode, year, options.startYear);
  return {
    ...base,
    dayNumber: index + 1,
    catchUp: false,
    readings: cols.map(col => ({
      column: plan.columns[col].id,
      columnKo: plan.columns[col].ko,
      label: plan.days[index][col].label,
      source: plan.days[index][col].source,
      segments: plan.days[index][col].segments,
    })),
  };
}

export function monthTable(plan, year, month, options = {}) {
  const y = Number(year); const m = Number(month);
  if (!Number.isInteger(y) || y < 1900 || y > 2200 || !Number.isInteger(m) || m < 1 || m > 12) throw new RangeError('invalid_month');
  const rows = [];
  for (let d = 1; d <= daysInMonth(y, m); d += 1) {
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    rows.push(readingsForDate(plan, iso, options));
  }
  return { planId: plan.id, year: y, month: m, mode: options.mode === 'two-year' ? 'two-year' : 'one-year', rows };
}

// 진도: 완료 키 집합(날짜|열) → 통계. 통독률은 참고 지표일 뿐 신앙 평가에 쓰지 않는다.
export function progressSummary(plan, completedKeys, { year, mode = 'one-year', startYear } = {}) {
  const done = new Set(completedKeys || []);
  const cols = columnsFor(mode, year, startYear).map(c => plan.columns[c].id);
  const total = 365 * cols.length;
  let count = 0;
  for (const key of done) {
    const [date, column] = String(key).split('|');
    if (isIsoDate(date) && date.startsWith(`${year}-`) && cols.includes(column) && planDayIndex(date) !== null) count += 1;
  }
  return { total, completed: count, percent: total ? Math.round((count / total) * 1000) / 10 : 0, note: '통독률은 개인 기록용이며 신앙 수준을 평가하지 않습니다.' };
}

// 놓친 본문: 오늘 이전 날짜 중 완료되지 않은 항목
export function missedReadings(plan, completedKeys, today, options = {}) {
  const done = new Set(completedKeys || []);
  const year = Number(today.slice(0, 4));
  const out = [];
  for (let m = 1; m <= 12; m += 1) {
    for (let d = 1; d <= daysInMonth(year, m); d += 1) {
      const iso = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (iso >= today) return out;
      const day = readingsForDate(plan, iso, options);
      for (const r of day.readings) if (!done.has(`${iso}|${r.column}`)) out.push({ date: iso, ...r });
    }
  }
  return out;
}

// ---- 성경 전체 1독 (3개월·6개월·1년) ----
// 맥체인 표와 독립된 읽기표다. 시작일부터 'N일째'로 진행하며, 기록도 날짜가 아니라
// 'N일째|구약·신약'으로 남긴다. 그래서 시작일을 옮겨도 이미 읽은 본문의 체크가 어긋나지 않는다.
export const PACE_IDS = Object.freeze(['whole-3m', 'whole-6m', 'whole-12m']);
const DAY_MS = 86400000;

export function isPaceId(value) { return PACE_IDS.includes(value); }

function utcDay(isoDate) {
  if (!isIsoDate(isoDate)) throw new RangeError('invalid_date');
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

export function addDays(isoDate, count) {
  return new Date((utcDay(isoDate) + count) * DAY_MS).toISOString().slice(0, 10);
}

// 시작일이 1일째. 시작 전이면 0 이하, 끝난 뒤면 pace.days보다 크다.
export function paceDayNumber(startDate, isoDate) {
  return utcDay(isoDate) - utcDay(startDate) + 1;
}

function chapterReading(chapters) {
  const runs = [];
  for (const { book, ko, chapter } of chapters) {
    const last = runs.at(-1);
    if (last && last.book === book) last.to = chapter; else runs.push({ book, ko, from: chapter, to: chapter });
  }
  return {
    label: runs.map(r => `${r.ko} ${r.from === r.to ? r.from : `${r.from}-${r.to}`}`).join(' · '),
    segments: chapters.map(({ book, chapter }) => ({ book, chapter })),
  };
}

// 압축된 데이터(장 누계)를 날짜별 본문으로 펼친다. 결과는 읽기 전용 정본으로 쓴다.
export function buildPace(data, paceId) {
  if (!data || data.schema !== 'ekodi.pace-plan.v1') throw new TypeError('invalid_pace_schema');
  const pace = data.paces.find(p => p.id === paceId);
  if (!pace) throw new RangeError('unknown_pace');
  const lists = Object.fromEntries(data.columns.map(({ id }) => [id,
    data.books[id].flatMap(([book, ko, count]) => Array.from({ length: count }, (_, i) => ({ book, ko, chapter: i + 1 })))]));
  const days = Array.from({ length: pace.days }, (_, i) => data.columns.flatMap(({ id, ko }) => {
    const chapters = lists[id].slice(i ? pace.ends[id][i - 1] : 0, pace.ends[id][i]);
    return chapters.length ? [{ key: `${i + 1}|${id}`, column: id, columnKo: ko, ...chapterReading(chapters) }] : [];
  }));
  return { id: pace.id, nameKo: pace.nameKo, columns: data.columns, dayCount: pace.days, days };
}

export function paceReadingsForDate(pace, startDate, isoDate) {
  const dayNumber = paceDayNumber(startDate, isoDate);
  const phase = dayNumber < 1 ? 'before' : dayNumber > pace.dayCount ? 'after' : 'reading';
  return { date: isoDate, dayNumber, phase, readings: phase === 'reading' ? pace.days[dayNumber - 1] : [] };
}

export function paceProgress(pace, completedKeys) {
  const done = new Set(completedKeys || []);
  const all = pace.days.flat();
  const completed = all.filter(r => done.has(r.key)).length;
  return { total: all.length, completed, percent: Math.round((completed / all.length) * 1000) / 10 };
}

export function paceMissed(pace, startDate, completedKeys, today) {
  const done = new Set(completedKeys || []);
  return pace.days.slice(0, Math.max(0, paceDayNumber(startDate, today) - 1))
    .flatMap((readings, i) => readings.filter(r => !done.has(r.key)).map(r => ({ date: addDays(startDate, i), ...r })));
}
